#!/usr/bin/env bash
#
# backup ฐานข้อมูล + ไฟล์อัปโหลด แบบเข้ารหัส ไปเก็บนอกเครื่อง (offsite) ด้วย restic
# ใช้บน server จริงเท่านั้น ตั้งให้รันทุกคืนด้วย cron (ดู docs/deploy.md หัวข้อ "Backup")
#
# ต้องมีไฟล์ /etc/hr-backup.env (chmod 600 เจ้าของ root) อย่างน้อย:
#   RESTIC_REPOSITORY=...        ที่เก็บ backup นอกเครื่อง เช่น s3:..., sftp:..., b2:...
#   RESTIC_PASSWORD_FILE=/etc/hr-backup.pass   รหัสเข้ารหัส backup (หายแล้วกู้ข้อมูลไม่ได้ ต้องเก็บสำเนาไว้ที่อื่น)
#   (และ key ของผู้ให้บริการที่เก็บ เช่น AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY)
#   ALERT_WEBHOOK=...   (ไม่บังคับ) Discord webhook สำหรับแจ้งข้อผิดพลาด
#   HEARTBEAT_URL=...   (ไม่บังคับ) URL สำหรับแจ้งว่างานสำเร็จ
#
# ข้อมูลในไฟล์ backup มีเลขบัตรประชาชนและบัญชีธนาคาร (PDPA) restic เข้ารหัสก่อนส่งออกเสมอ
# ไฟล์ชั่วคราวในเครื่องลบทิ้งทุกครั้ง

set -euo pipefail

notify_backup_failure() {
  local status="$1" line="$2"
  local webhook="${ALERT_WEBHOOK:-${ALERT_WEBHOOK_URL:-}}"
  local message="HR server: backup ล้มเหลวที่บรรทัด ${line} (exit ${status}) ดู log ที่ journalctl -t hr-backup"

  trap - ERR
  printf '%s\n' "$message" >&2 || true
  if [[ -n "$webhook" ]]; then
    if ! curl -fsS -m 10 -H 'Content-Type: application/json' \
      --data "$(printf '{"content":"%s"}' "$message")" -- "$webhook" >/dev/null 2>&1; then
      printf '%s\n' 'ส่ง webhook แจ้ง backup ล้มเหลวไม่สำเร็จ' >&2 || true
    fi
  fi
  exit "$status"
}

trap 'notify_backup_failure "$?" "$LINENO"' ERR

APP_DIR="${APP_DIR:-/opt/hr}"
COMPOSE=(docker compose -f "$APP_DIR/docker-compose.prod.yml" --env-file "$APP_DIR/.env.production")
set -a
# shellcheck disable=SC1091
source /etc/hr-backup.env
set +a

WORK_DIR="$(mktemp -d /tmp/hr-backup.XXXXXX)"
trap 'rm -rf -- "$WORK_DIR" || true' EXIT
chmod 700 "$WORK_DIR"

echo "[$(date -Is)] dump ฐานข้อมูล"
"${COMPOSE[@]}" exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' >"$WORK_DIR/hr.dump"

echo "[$(date -Is)] รวมไฟล์อัปโหลด"
"${COMPOSE[@]}" exec -T app tar -C /data -cf - uploads >"$WORK_DIR/uploads.tar"

echo "[$(date -Is)] ส่ง backup แบบเข้ารหัส"
restic backup --host hr-server --tag hr "$WORK_DIR/hr.dump" "$WORK_DIR/uploads.tar"

# เก็บรายวัน 14 วัน รายสัปดาห์ 8 สัปดาห์ รายเดือน 12 เดือน (ปรับตามนโยบายเก็บข้อมูลของบริษัท)
restic forget --host hr-server --tag hr --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --prune

# สุ่มตรวจว่า backup อ่านได้จริง (5% ของข้อมูล)
restic check --read-data-subset=5%

rm -rf -- "$WORK_DIR"
trap - EXIT
echo "[$(date -Is)] backup เสร็จ"

if [[ -n "${HEARTBEAT_URL:-}" ]] && ! curl -fsS -m 10 -- "$HEARTBEAT_URL" >/dev/null 2>&1; then
  printf '%s\n' 'ส่ง heartbeat ของ backup ไม่สำเร็จ' >&2 || true
fi
