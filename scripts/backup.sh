#!/usr/bin/env bash
#
# backup ฐานข้อมูล + ไฟล์อัปโหลด แบบเข้ารหัส ไปเก็บนอกเครื่อง (offsite) ด้วย restic
# ใช้บน server จริงเท่านั้น ตั้งให้รันทุกคืนด้วย cron (ดู docs/deploy.md หัวข้อ "Backup")
#
# ต้องมีไฟล์ /etc/hr-backup.env (chmod 600 เจ้าของ root) อย่างน้อย:
#   RESTIC_REPOSITORY=...        ที่เก็บ backup นอกเครื่อง เช่น s3:..., sftp:..., b2:...
#   RESTIC_PASSWORD_FILE=/etc/hr-backup.pass   รหัสเข้ารหัส backup (หายแล้วกู้ข้อมูลไม่ได้ ต้องเก็บสำเนาไว้ที่อื่น)
#   (และ key ของผู้ให้บริการที่เก็บ เช่น AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY)
#
# ข้อมูลในไฟล์ backup มีเลขบัตรประชาชนและบัญชีธนาคาร (PDPA) restic เข้ารหัสก่อนส่งออกเสมอ
# ไฟล์ชั่วคราวในเครื่องลบทิ้งทุกครั้ง

set -euo pipefail

APP_DIR="${APP_DIR:-/opt/hr}"
COMPOSE=(docker compose -f "$APP_DIR/docker-compose.prod.yml" --env-file "$APP_DIR/.env.production")
WORK_DIR="$(mktemp -d /tmp/hr-backup.XXXXXX)"
trap 'rm -rf "$WORK_DIR"' EXIT
chmod 700 "$WORK_DIR"

# shellcheck disable=SC1091
set -a; source /etc/hr-backup.env; set +a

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

echo "[$(date -Is)] backup เสร็จ"
