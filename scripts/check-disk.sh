#!/usr/bin/env bash
#
# เตือนเมื่อพื้นที่ disk ของ server ใกล้เต็ม (ฐานข้อมูลและไฟล์อัปโหลดเขียนไม่ได้ = ระบบใช้งานไม่ได้)
# ตั้งให้รันทุกชั่วโมงด้วย cron (ดู docs/deploy.md) ผลลัพธ์อยู่ใน syslog: journalctl -t hr-disk
#
# ถ้าต้องการให้ส่งแจ้งเตือนออกไปภายนอก ให้ตั้ง ALERT_WEBHOOK_URL ใน /etc/hr-backup.env
# (รูปแบบข้อความของ Discord webhook ถ้าใช้ Slack/Google Chat ให้แก้ key "content" ตามผู้ให้บริการ) ข้อความไม่มีข้อมูลส่วนบุคคล

set -euo pipefail

THRESHOLD="${THRESHOLD:-80}"
[ -f /etc/hr-backup.env ] && { set -a; source /etc/hr-backup.env; set +a; }

usage="$(df --output=pcent / | tail -1 | tr -dc '0-9')"
if [ "$usage" -ge "$THRESHOLD" ]; then
  message="HR server: disk ใช้ไปแล้ว ${usage}% (เกิน ${THRESHOLD}%) ตรวจด้วย: docker system df และ du -sh /var/lib/docker/volumes/*"
  logger -t hr-disk -p user.warning "$message"
  if [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    curl -fsS -m 10 -H 'Content-Type: application/json' \
      --data "$(printf '{"content":"%s"}' "$message")" "$ALERT_WEBHOOK_URL" >/dev/null || true
  fi
else
  logger -t hr-disk "disk ใช้ไป ${usage}%"
fi
