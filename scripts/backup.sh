#!/usr/bin/env bash
#
# backup ฐานข้อมูล + ไฟล์อัปโหลด แบบเข้ารหัส ไปเก็บนอกเครื่อง (offsite) ด้วย restic
# ใช้บน server จริงเท่านั้น ตั้งให้รันทุกคืนด้วย cron (ดู docs/deploy.md หัวข้อ "Backup")
#
# ต้องมีไฟล์ /etc/hr-backup.env (chmod 600 เจ้าของ root) อย่างน้อย:
#   RESTIC_REPOSITORY=...        ที่เก็บ backup นอกเครื่อง เช่น s3:..., sftp:..., b2:...
#   RESTIC_PASSWORD_FILE=/etc/hr-backup.pass   รหัสเข้ารหัส backup (หายแล้วกู้ข้อมูลไม่ได้ ต้องเก็บสำเนาไว้ที่อื่น)
#   (และ key ของผู้ให้บริการที่เก็บ เช่น AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY)
#   ALERT_WEBHOOK=...   (ไม่บังคับ) Discord webhook สำหรับแจ้งข้อผิดพลาด (ใช้ร่วมกับ check-disk.sh)
#   HEARTBEAT_URL=...   (ไม่บังคับ) URL สำหรับแจ้งว่างานสำเร็จ
#   BACKUP_TMPDIR=...   (ไม่บังคับ) ที่พักไฟล์ชั่วคราวก่อนส่งออก ค่าเริ่มต้น /var/tmp (อยู่บน disk ไม่ใช่ RAM)
#   BACKUP_RESERVE_MB=... (ไม่บังคับ) พื้นที่ที่ต้องเหลือไว้ให้ระบบหลังพักไฟล์ ค่าเริ่มต้น 1024
# (ทดสอบนอก server: ตั้ง APP_DIR, HR_BACKUP_ENV, BACKUP_LOCK_FILE ให้ชี้ไปที่อื่นได้)
#
# ข้อมูลในไฟล์ backup มีเลขบัตรประชาชนและบัญชีธนาคาร (PDPA) restic เข้ารหัสก่อนส่งออกเสมอ
# ไฟล์ชั่วคราวในเครื่องลบทิ้งทุกครั้ง

set -euo pipefail

ENV_FILE="${HR_BACKUP_ENV:-/etc/hr-backup.env}"

send_alert() {
  local message="$1"
  local webhook="${ALERT_WEBHOOK:-${ALERT_WEBHOOK_URL:-}}"

  printf '%s\n' "$message" >&2 || true
  if [[ -n "$webhook" ]]; then
    if ! curl -fsS -m 10 -H 'Content-Type: application/json' \
      --data "$(printf '{"content":"%s"}' "$message")" -- "$webhook" >/dev/null 2>&1; then
      printf '%s\n' 'ส่ง webhook แจ้ง backup ล้มเหลวไม่สำเร็จ' >&2 || true
    fi
  fi
}

notify_backup_failure() {
  local status="$1" line="$2"
  trap - ERR
  send_alert "HR server: backup ล้มเหลวที่บรรทัด ${line} (exit ${status}) ดู log ที่ journalctl -t hr-backup"
  exit "$status"
}

# หยุดพร้อมแจ้งเหตุผลที่อ่านเข้าใจได้ (ไม่ใช่แค่เลขบรรทัด) ข้อความต้องไม่มีข้อมูลส่วนบุคคล
fail() {
  trap - ERR
  send_alert "HR server: backup ไม่ได้ทำ: $1"
  exit 1
}

trap 'notify_backup_failure "$?" "$LINENO"' ERR

[[ -r "$ENV_FILE" ]] || fail "ยังไม่มีไฟล์ตั้งค่า ${ENV_FILE} (ดู docs/deploy.md หัวข้อ 5)"

APP_DIR="${APP_DIR:-/opt/hr}"
COMPOSE=(docker compose -f "$APP_DIR/docker-compose.prod.yml" --env-file "$APP_DIR/.env.production")
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# กันรันซ้อนกัน (cron กับสั่งเอง) เพราะจะแย่งพื้นที่ดิสก์และ lock ของ restic
exec 9>"${BACKUP_LOCK_FILE:-/run/lock/hr-backup.lock}"
flock -n 9 || fail "มี backup อีกรอบกำลังทำงานอยู่"

# พักไฟล์บน disk (/var/tmp) ไม่ใช่ /tmp ซึ่งบางระบบเป็น RAM (tmpfs) และไฟล์อัปโหลดอาจใหญ่กว่า RAM
WORK_BASE="${BACKUP_TMPDIR:-/var/tmp}"
RESERVE_MB="${BACKUP_RESERVE_MB:-1024}"

# ไฟล์พักที่ค้างจากรอบที่เครื่องดับกลางคัน (trap ไม่ได้ทำงาน) มีข้อมูลส่วนบุคคล ลบทิ้งก่อนเริ่ม
find "$WORK_BASE" -maxdepth 1 -type d -name 'hr-backup.*' -mmin +720 -exec rm -rf -- {} +

# เช็คพื้นที่ก่อนเริ่ม: ถ้า dump + tar ทำ disk เต็ม ฐานข้อมูลจริงที่อยู่บน disk เดียวกันจะเขียนไม่ได้
# (ขนาดฐานข้อมูลบนดิสก์ใหญ่กว่า dump ที่บีบอัดแล้ว จึงเป็นการประเมินแบบเผื่อไว้)
db_bytes="$("${COMPOSE[@]}" exec -T db sh -c \
  'psql -X -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_database_size(current_database())"' | tr -dc '0-9')"
uploads_kb="$("${COMPOSE[@]}" exec -T app du -sk /data/uploads | cut -f1 | tr -dc '0-9')"
[[ -n "$db_bytes" && -n "$uploads_kb" ]] || fail "อ่านขนาดฐานข้อมูลหรือไฟล์อัปโหลดไม่ได้ (ตรวจว่า app และ db ทำงานอยู่: hr ps)"
need_kb=$((db_bytes / 1024 + uploads_kb + RESERVE_MB * 1024))
avail_kb="$(df -Pk "$WORK_BASE" | awk 'NR == 2 { print $4 }')"
if ((avail_kb < need_kb)); then
  fail "พื้นที่ว่างที่ ${WORK_BASE} เหลือ $((avail_kb / 1024)) MB ต้องการอย่างน้อย $((need_kb / 1024)) MB ตรวจด้วย: df -h และ docker system df"
fi

WORK_DIR="$(mktemp -d "$WORK_BASE/hr-backup.XXXXXX")"
trap 'rm -rf -- "$WORK_DIR" || true' EXIT
chmod 700 "$WORK_DIR"

echo "[$(date -Is)] dump ฐานข้อมูล"
"${COMPOSE[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' >"$WORK_DIR/hr.dump"

echo "[$(date -Is)] รวมไฟล์อัปโหลด"
"${COMPOSE[@]}" exec -T app tar -C /data -cf - uploads >"$WORK_DIR/uploads.tar"

echo "[$(date -Is)] ส่ง backup แบบเข้ารหัส"
restic backup --host hr-server --tag hr "$WORK_DIR/hr.dump" "$WORK_DIR/uploads.tar"

# เก็บรายวัน 14 วัน รายสัปดาห์ 8 สัปดาห์ รายเดือน 12 เดือน (ปรับตามนโยบายเก็บข้อมูลของบริษัท)
# --group-by host,tags: path ของไฟล์พักสุ่มใหม่ทุกคืน ถ้าจัดกลุ่มตาม path ซึ่งเป็นค่าเริ่มต้นของ restic
# ทุก snapshot จะอยู่คนละกลุ่ม ไม่มีอันไหนถูกลบ และที่เก็บจะโตไปเรื่อยๆ
restic forget --host hr-server --tag hr --group-by host,tags \
  --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune

# สุ่มตรวจว่า backup อ่านได้จริง (5% ของข้อมูล)
restic check --read-data-subset=5%

rm -rf -- "$WORK_DIR"
trap - EXIT
echo "[$(date -Is)] backup เสร็จ"

if [[ -n "${HEARTBEAT_URL:-}" ]] && ! curl -fsS -m 10 -- "$HEARTBEAT_URL" >/dev/null 2>&1; then
  printf '%s\n' 'ส่ง heartbeat ของ backup ไม่สำเร็จ' >&2 || true
fi
