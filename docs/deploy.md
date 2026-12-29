# คู่มือ deploy ระบบ HR ขึ้น server จริง (VPS)

คู่มือนี้เขียนสำหรับคนที่ยังไม่คล่อง Linux ให้ทำตามทีละขั้น คำสั่งทั้งหมดรันบน server ในฐานะ user `deploy`
(เข้าด้วย `ssh deploy@<IP ของ server>`) ยกเว้นที่บอกว่ารันบนเครื่องตัวเอง

ภาพรวม: ทุกอย่างรันใน Docker 3 กล่อง

| กล่อง | หน้าที่ | เปิดพอร์ตออกนอกเครื่อง |
| --- | --- | --- |
| `caddy` | รับคนเข้าเว็บ ทำ HTTPS ให้อัตโนมัติ | 80, 443 |
| `app` | ตัวเว็บ (Next.js) | ไม่เปิด |
| `db` | PostgreSQL | ไม่เปิด |

> **ห้ามเด็ดขาดบน server:** `npm run db:seed`, `npm run db:reset`, `prisma migrate dev`, `prisma migrate reset`
> (ล้างหรือเขียนทับข้อมูลจริง) · ห้าม commit หรือส่ง `.env.production` ให้ใคร · ห้ามเพิ่ม `ports:` ให้ `db` หรือ `app`
> (พอร์ตที่ Docker เปิดจะข้าม firewall ufw)

---

## 0. ก่อนเริ่ม

- server ทำ hardening แล้ว (user `deploy`, เข้าด้วย SSH key เท่านั้น, ufw เปิดแค่ OpenSSH + 80 + 443)
- โดเมน: เพิ่ม **A record** ของ `hr` ชี้ไปที่ IP ของ server ในหน้าจัดการ DNS ของโดเมนบริษัท
  ตรวจจากเครื่องตัวเองว่าชี้ถูกแล้ว: `nslookup hr.<โดเมนบริษัท>` ต้องได้ IP ของ server
- ตั้งเวลา server เป็นเวลาไทย: `sudo timedatectl set-timezone Asia/Bangkok`

### OCR สำหรับเอกสารผู้สมัคร

อิมเมจ `app` ติดตั้ง Tesseract พร้อมชุดภาษาไทย/อังกฤษ และ Poppler สำหรับอ่านข้อความ PDF แล้ว
ไฟล์ชั่วคราวที่ใช้แปลงเอกสารจะถูกลบหลังอ่านเสร็จ ระบบไม่ส่งไฟล์ไปบริการ OCR ภายนอก
PDF ที่ต้องแปลงเป็นภาพรองรับไม่เกิน 10 หน้า ต่อครั้ง

เครื่องพัฒนา Windows ติดตั้งเครื่องมือด้วย:

```powershell
winget install --id UB-Mannheim.TesseractOCR --exact
winget install --id oschwartz10612.Poppler --exact
```

จากนั้นสร้างโฟลเดอร์ชุดภาษาเฉพาะของโปรเจกต์ เปิด PowerShell ใหม่ แล้วรัน:

```powershell
$env:TESSDATA_DIR = Join-Path $env:LOCALAPPDATA "hrProgram\ocr\tessdata"
New-Item -ItemType Directory -Force -Path $env:TESSDATA_DIR | Out-Null
Copy-Item "C:\Program Files\Tesseract-OCR\tessdata\eng.traineddata" $env:TESSDATA_DIR
Invoke-WebRequest `
  -Uri "https://github.com/tesseract-ocr/tessdata_fast/raw/main/tha.traineddata" `
  -OutFile (Join-Path $env:TESSDATA_DIR "tha.traineddata")
$env:TESSERACT_CMD = "C:\Program Files\Tesseract-OCR\tesseract.exe"
npm run dev
```

ระบบค้นหา Poppler ที่ติดตั้งผ่าน WinGet ให้อัตโนมัติบน Windows หากติดตั้งไว้ที่อื่น ให้กำหนด
`PDFTOTEXT_CMD` และ `PDFTOPPM_CMD` เป็น path เต็มของ `pdftotext` และ `pdftoppm` ก่อนเริ่ม `npm run dev`
ตัวแปร `$env:` มีผลเฉพาะ PowerShell หน้าต่างนั้น จึงต้องเริ่มเซิร์ฟเวอร์จากหน้าต่างที่กำหนดตัวแปรไว้

## 1. ติดตั้ง Docker Engine (ครั้งเดียว)

```bash
sudo apt update && sudo apt install -y ca-certificates curl git restic
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker deploy
```

ออกจาก SSH แล้วเข้าใหม่ (ให้สิทธิ์กลุ่ม docker มีผล) แล้วตรวจ: `docker run --rm hello-world`

> ถ้า Ubuntu รุ่นใหม่มากจนยังไม่มีใน repo ของ Docker ให้เปลี่ยน `$VERSION_CODENAME` เป็นชื่อรุ่น LTS ล่าสุด เช่น `noble`

## 2. เอาโค้ดขึ้น server

```bash
sudo mkdir -p /opt/hr && sudo chown deploy:deploy /opt/hr
git clone https://github.com/kritsakornMick/hrProgram.git /opt/hr
cd /opt/hr
```

> ถ้าเปลี่ยน repo เป็น private ให้สร้าง **deploy key แบบอ่านอย่างเดียว** (GitHub > Settings > Deploy keys) แล้ว clone ด้วย SSH

## 3. ตั้งค่าลับ (.env.production)

```bash
cd /opt/hr
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 24      # คัดลอกผลลัพธ์ไปใส่ POSTGRES_PASSWORD
openssl rand -base64 32   # คัดลอกผลลัพธ์ไปใส่ BETTER_AUTH_SECRET
nano .env.production      # แก้ APP_DOMAIN, POSTGRES_PASSWORD, BETTER_AUTH_SECRET แล้ว Ctrl+O Enter Ctrl+X
```

เก็บสำเนา `.env.production` ไว้ในที่ปลอดภัย (เช่น password manager ของบริษัท) ถ้าหายต้องตั้งใหม่และทุกคนต้องเข้าสู่ระบบใหม่

ตั้งตัวย่อคำสั่งไว้ใช้ทุกขั้นถัดไป (พิมพ์ครั้งเดียว และเพิ่มใน `~/.bashrc` ให้มีทุกครั้งที่เข้า):

```bash
echo 'alias hr="docker compose -f /opt/hr/docker-compose.prod.yml --env-file /opt/hr/.env.production"' >> ~/.bashrc
source ~/.bashrc
```

## 4. เปิดระบบครั้งแรก

```bash
cd /opt/hr
hr build                                  # ใช้เวลาหลายนาทีครั้งแรก
hr up -d db                               # เปิดฐานข้อมูลก่อน
hr --profile tools run --rm tools         # สร้างตาราง (prisma migrate deploy)
hr --profile tools run --rm tools npx tsx scripts/create-admin.ts admin@<โดเมนบริษัท> "ชื่อ-สกุล ผู้ดูแล"
hr up -d                                  # เปิดเว็บ + caddy
hr ps                                     # ทุกกล่องต้องเป็น running / healthy
```

เปิด `https://hr.<โดเมนบริษัท>` ในเบราว์เซอร์ ต้องเห็นหน้าเข้าสู่ระบบและรูปกุญแจ (HTTPS)
เข้าสู่ระบบด้วย admin แล้วเพิ่มผู้ใช้คนอื่นที่เมนู **ตั้งค่าระบบ > ผู้ใช้งานระบบ** และผูกบัญชีกับพนักงาน

ผู้สมัครเปิด `https://hr.<โดเมนบริษัท>/apply` เพื่อกรอกและส่งใบสมัครได้โดยไม่ต้องเข้าสู่ระบบ
เจ้าหน้าที่ใช้ `https://hr.<โดเมนบริษัท>/login` ตามเดิม เมื่อส่งสำเร็จ ระบบจะสร้างใบสมัครและรายการตรวจเอกสาร
ให้ฝ่าย HR ใน transaction เดียวกัน ไฟล์แนบอยู่ในพื้นที่ private ของระบบ

หน้า `/apply` จำกัดการส่งใบสมัครไว้ 20 ครั้งต่อ IP ต่อชั่วโมง และการอ่าน OCR 10 ครั้งต่อ IP ต่อ 10 นาที
พร้อม honeypot; เป็นการกันสแปมระดับพื้นฐาน ไม่ใช่ CAPTCHA หรือระบบป้องกัน DDoS และตัวนับอยู่ในหน่วยความจำ
ของ app process (เริ่มใหม่แล้วตัวนับจะเริ่มใหม่) หน้าแบบฟอร์มจะล้างข้อมูลที่ยังไม่ส่งหลังไม่มีการใช้งาน 5 นาที

## 5. Backup (ต้องทำก่อนใส่ข้อมูลจริง)

backup เข้ารหัสด้วย restic แล้วเก็บ **นอก server** (server พัง/โดนลบ ข้อมูลยังอยู่) เลือกที่เก็บ 1 แบบ
เช่น S3-compatible storage (Backblaze B2, Cloudflare R2, Wasabi) หรือ server อื่นผ่าน SFTP

```bash
# 1) รหัสเข้ารหัส backup (หายแล้วกู้ข้อมูลไม่ได้ เก็บสำเนาไว้ใน password manager ด้วย)
openssl rand -base64 32 | sudo tee /etc/hr-backup.pass >/dev/null
sudo chmod 600 /etc/hr-backup.pass

# 2) ค่าตั้งของที่เก็บ (ตัวอย่าง S3-compatible)
sudo tee /etc/hr-backup.env >/dev/null <<'EOF'
RESTIC_REPOSITORY=s3:https://<endpoint>/<bucket>/hr
RESTIC_PASSWORD_FILE=/etc/hr-backup.pass
AWS_ACCESS_KEY_ID=<key>
AWS_SECRET_ACCESS_KEY=<secret>
# ตัวเลือกแจ้งเตือน ใส่ URL ในเครื่องหมายอัญประกาศ หรือเว้นว่าง
# ALERT_WEBHOOK ใช้ทั้งแจ้ง backup ล้มเหลว (backup.sh) และแจ้ง disk ใกล้เต็ม (check-disk.sh)
ALERT_WEBHOOK=""
HEARTBEAT_URL=""
EOF
sudo chmod 600 /etc/hr-backup.env

# 3) สร้างที่เก็บ (ครั้งเดียว) แล้วลอง backup
sudo bash -c 'set -a; source /etc/hr-backup.env; restic init'
sudo bash /opt/hr/scripts/backup.sh

# 4) ให้รันทุกคืนตี 2 และเช็คพื้นที่ disk ทุกชั่วโมง
sudo tee /etc/cron.d/hr >/dev/null <<'EOF'
0 2 * * * root bash -o pipefail -c 'bash /opt/hr/scripts/backup.sh 2>&1 | logger -t hr-backup'
15 * * * * root bash /opt/hr/scripts/check-disk.sh
EOF
```

ดูผล backup: `journalctl -t hr-backup --since today` · ดูรายการ backup: `sudo bash -c 'set -a; source /etc/hr-backup.env; restic snapshots'`

หลัง backup ครบ 2 คืน ตรวจว่านโยบายลบของเก่ามองทุก snapshot เป็นกลุ่มเดียว (ไม่อย่างนั้นของเก่าจะไม่ถูกลบ
และที่เก็บโตไปเรื่อยๆ) คำสั่งนี้แค่แสดงผล ไม่ลบจริง ต้องมีหัวข้อ `snapshots for (host [hr-server], tags [hr])` เพียงหัวข้อเดียว:
`sudo bash -c 'set -a; source /etc/hr-backup.env; restic forget --host hr-server --tag hr --group-by host,tags --keep-daily 14 --keep-weekly 8 --keep-monthly 12 --dry-run'`

`backup.sh` พักไฟล์ dump และไฟล์อัปโหลดที่ `/var/tmp` ก่อนส่งออก (ไม่ใช้ `/tmp` เพราะ Ubuntu รุ่นใหม่เก็บ `/tmp` ไว้ใน RAM)
ก่อนเริ่มจะเช็คว่าพื้นที่ว่างพอสำหรับฐานข้อมูล + ไฟล์อัปโหลด และยังเหลือให้ระบบอีก 1 GB ถ้าไม่พอจะไม่ทำและแจ้งเตือน
(ปรับด้วย `BACKUP_TMPDIR` และ `BACKUP_RESERVE_MB` ใน `/etc/hr-backup.env`) ถ้ามี backup อีกรอบทำงานอยู่ รอบใหม่จะไม่ทำซ้อน

ตั้ง `ALERT_WEBHOOK` เป็น Discord webhook ค่าเดียวใช้ได้ทั้งสองสคริปต์: `backup.sh` แจ้งเมื่องานล้มพร้อมสาเหตุ
(ไม่มีไฟล์ตั้งค่า พื้นที่ไม่พอ หรือเลขบรรทัดที่ล้ม) และ `check-disk.sh` แจ้งเมื่อ disk ใช้เกิน 80%
ชื่อเดิม `ALERT_WEBHOOK_URL` ยังใช้ได้ ข้อความไม่มีข้อมูลส่วนบุคคล
ตั้ง `HEARTBEAT_URL` เป็น URL ที่รับ GET เมื่อสำรอง ตรวจสอบ และลบไฟล์ชั่วคราวสำเร็จ
ตั้งรอบแจ้งเตือนเมื่อขาด heartbeat ให้เผื่อเวลาที่งาน backup ใช้ และเก็บ URL ทั้งสองเป็นความลับในไฟล์สิทธิ์ 600

**ทดสอบกู้คืนอย่างน้อยเดือนละครั้ง**

กู้ snapshot ล่าสุดของระบบ HR ลงในโฟลเดอร์ที่ root เข้าถึงได้ แล้วใช้ `pg_restore` กับฐานชื่อ `hr_restore_test_*`
ที่สร้างใหม่ (ไม่แตะฐานจริงและไฟล์จริง) สคริปต์จะแสดงเฉพาะยอดแถวของตารางหลักเพื่อนำมาเทียบกับฐานจริง
ยอดอาจต่างกันเมื่อมีการเพิ่มหรือลบข้อมูลหลังเวลาที่สำรอง ให้ตรวจความต่างกับเวลาของ snapshot
จากนั้นตรวจว่าไฟล์ทุกไฟล์ที่ฐานใน backup อ้างถึง (รูปพนักงาน ลายเซ็น เอกสารผู้สมัคร) มีอยู่ใน backup ครบ
ถ้าขาดจะแสดง path ที่ขาด (ไม่มีข้อมูลส่วนบุคคล) และจบด้วย error
บล็อกนี้ลบฐานทดสอบและไฟล์ที่กู้มาซึ่งมีข้อมูลส่วนบุคคลเมื่อจบ รวมถึงเมื่อคำสั่งล้มเหลว

```bash
sudo bash <<'BASH'
set -euo pipefail
umask 077
set -a
source /etc/hr-backup.env
set +a

compose=(docker compose -f /opt/hr/docker-compose.prod.yml --env-file /opt/hr/.env.production)
restore_dir="$(mktemp -d /var/tmp/hr-restore.XXXXXX)"
restore_db="hr_restore_test_${restore_dir##*.}"
restore_db_created=0

cleanup() {
  local status=$?
  if (( restore_db_created )); then
    "${compose[@]}" exec -T db sh -c 'dropdb -U "$POSTGRES_USER" -- "$1"' sh "$restore_db" || status=1
  fi
  rm -rf -- "$restore_dir" || status=1
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

restic restore latest --host hr-server --tag hr --target "$restore_dir"
# snapshot เก็บไฟล์ไว้ใต้ path เต็มของที่พัก (/var/tmp/hr-backup.*/ หรือ /tmp/hr-backup.*/ ของ backup รุ่นก่อน)
mapfile -t dumps < <(find "$restore_dir" -type f -path '*/hr-backup.*/hr.dump')
if [[ ${#dumps[@]} -ne 1 || ! -s "${dumps[0]}" ]]; then
  echo "ไม่พบ hr.dump ที่ใช้กู้คืนได้" >&2
  exit 1
fi
backup_dir="${dumps[0]%/*}"
tar -tf "$backup_dir/uploads.tar" >/dev/null

"${compose[@]}" exec -T db sh -c \
  'test "$1" != "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" -- "$1"' sh "$restore_db"
restore_db_created=1
"${compose[@]}" exec -T db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$1" --single-transaction --no-owner --no-privileges' \
  sh "$restore_db" < "$backup_dir/hr.dump"

count_sql="
SELECT 'applicant' AS table_name, count(*) AS row_count FROM public.applicant
UNION ALL SELECT 'company', count(*) FROM public.company
UNION ALL SELECT 'customer', count(*) FROM public.customer
UNION ALL SELECT 'document_attachment', count(*) FROM public.document_attachment
UNION ALL SELECT 'interview', count(*) FROM public.interview
UNION ALL SELECT 'staff', count(*) FROM public.staff
ORDER BY 1;"

echo "จำนวนแถวในฐานที่กู้จาก snapshot"
"${compose[@]}" exec -T db sh -c \
  'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' sh "$restore_db" "$count_sql"

echo "จำนวนแถวในฐานจริง ณ เวลาตรวจ"
"${compose[@]}" exec -T db sh -c \
  'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"' sh "$count_sql"

# ไฟล์ทุกไฟล์ที่ฐานใน backup อ้างถึง ต้องอยู่ใน uploads.tar ของ snapshot เดียวกัน
paths_sql="
SELECT p FROM (
  SELECT \"photoPath\" AS p FROM public.staff
  UNION ALL SELECT \"signaturePath\" FROM public.staff
  UNION ALL SELECT \"applicantPhotoFilePath\" FROM public.applicant
  UNION ALL SELECT \"idCardFilePath\" FROM public.applicant
  UNION ALL SELECT \"resumeFilePath\" FROM public.applicant
  UNION ALL SELECT \"filePath\" FROM public.document_attachment
) AS referenced WHERE p IS NOT NULL AND p <> '';"
"${compose[@]}" exec -T db sh -c \
  'psql -X -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' sh "$restore_db" "$paths_sql" \
  | LC_ALL=C sort -u >"$restore_dir/db-paths.txt"
tar -tf "$backup_dir/uploads.tar" | sed -n 's#^uploads/##p' | LC_ALL=C sort -u >"$restore_dir/tar-paths.txt"
LC_ALL=C comm -23 "$restore_dir/db-paths.txt" "$restore_dir/tar-paths.txt" >"$restore_dir/missing.txt"
echo "ไฟล์ที่ฐานอ้างถึง $(wc -l <"$restore_dir/db-paths.txt") ไฟล์ ไม่พบใน backup $(wc -l <"$restore_dir/missing.txt") ไฟล์"
if [[ -s "$restore_dir/missing.txt" ]]; then
  head -n 20 "$restore_dir/missing.txt"
  exit 1
fi
echo "ซ้อมกู้คืนผ่าน"
BASH
```

**กู้ระบบจริง** (เมื่อจำเป็นเท่านั้น ข้อมูลและไฟล์ปัจจุบันจะถูกแทนที่ด้วย snapshot ล่าสุด)

ใช้ได้ทั้งกู้บน server เดิม และกู้ลง server ใหม่ (ทำข้อ 1–3 ของคู่มือนี้ รัน `hr build` และสร้าง `/etc/hr-backup.env`
กับ `/etc/hr-backup.pass` ด้วยค่าเดิมก่อน) ระบบหยุดให้บริการระหว่างกู้ ไฟล์อัปโหลดที่เพิ่มหลังเวลา snapshot ยังค้างอยู่
แต่ฐานข้อมูลไม่อ้างถึงแล้ว ไม่กระทบการใช้งาน

```bash
sudo bash <<'BASH'
set -euo pipefail
umask 077
set -a
source /etc/hr-backup.env
set +a

compose=(docker compose -f /opt/hr/docker-compose.prod.yml --env-file /opt/hr/.env.production)
restore_dir="$(mktemp -d /var/tmp/hr-restore.XXXXXX)"
trap 'rm -rf -- "$restore_dir"' EXIT

restic restore latest --host hr-server --tag hr --target "$restore_dir"
mapfile -t dumps < <(find "$restore_dir" -type f -path '*/hr-backup.*/hr.dump')
if [[ ${#dumps[@]} -ne 1 || ! -s "${dumps[0]}" ]]; then
  echo "ไม่พบ hr.dump ที่ใช้กู้คืนได้ ยังไม่ได้แตะระบบ" >&2
  exit 1
fi
backup_dir="${dumps[0]%/*}"
tar -tf "$backup_dir/uploads.tar" >/dev/null

"${compose[@]}" up -d db
"${compose[@]}" stop app
"${compose[@]}" exec -T db sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --single-transaction' < "$backup_dir/hr.dump"
# ใช้ run (container ชั่วคราว) ไม่ใช่ exec เพราะ app ถูกหยุดอยู่ exec เข้า container ที่หยุดไม่ได้
"${compose[@]}" run --rm --no-deps -T app tar -C /data -xf - < "$backup_dir/uploads.tar"
"${compose[@]}" up -d
"${compose[@]}" ps
BASH
```

จากนั้นเปิดเว็บ ล็อกอิน และเปิดรูปพนักงานหรือเอกสารผู้สมัครสัก 2–3 รายการเพื่อยืนยันว่าไฟล์กลับมาครบ

## 6. อัปเดตระบบเมื่อมีโค้ดใหม่ (หลัง merge PR)

```bash
cd /opt/hr
sudo bash scripts/backup.sh               # backup ก่อนอัปเดตทุกครั้ง
git pull
hr build
hr --profile tools build tools
hr --profile tools run --rm tools         # migration ใหม่ (ถ้ามี)
hr up -d
hr ps && hr logs --tail 50 app
```

ย้อนกลับเมื่ออัปเดตแล้วพัง: `git log --oneline` หา commit ก่อนหน้า แล้ว `git checkout <commit>` + `hr build` + `hr up -d`
(ถ้า migration เปลี่ยนตารางไปแล้ว ให้กู้ฐานข้อมูลจาก backup ที่ทำก่อนอัปเดต)

## 7. ดูปัญหา

| อาการ | ตรวจ |
| --- | --- |
| ทุกหน้าตอบ 500 | `hr logs --tail 100 app` (ค่าตั้งผิด เช่น UPLOAD_DIR หรือ DATABASE_URL) |
| เปิดเว็บไม่ได้ / ไม่มี HTTPS | DNS ชี้ถูกไหม (`nslookup`), ufw เปิด 80/443 ไหม (`sudo ufw status`), `hr logs caddy` |
| disk ใกล้เต็ม | `df -h /`, `docker system df`, ลบ image เก่า: `docker image prune -f` |
| เข้าสู่ระบบบ่อยแล้วโดนบล็อก | เข้าสู่ระบบด้วยอีเมลได้ 20 ครั้งต่อ 5 นาทีต่อ IP (นับรวมทุกคนที่ใช้เน็ตออฟฟิศเดียวกัน) ให้รอ 5 นาทีหลังครั้งล่าสุดที่ระบบรับไปตรวจ ตัวนับแยกตามโปรเซสและเริ่มใหม่เมื่อรีสตาร์ตแอป |

log ของ Docker จำกัดขนาดไว้แล้ว (กล่องละไม่เกิน 50 MB) ไม่ต้องลบเอง

## 8. ระบบอื่นบน server เดียวกัน (การตลาด หน้ารวมระบบ และสต็อคสินค้า)

แต่ละระบบมี repo, โฟลเดอร์ และฐานข้อมูลของตัวเอง แต่ใช้ `caddy` ของระบบ HR ตัวเดียวรับทุกเว็บ
เชื่อมกันผ่าน network ชื่อ `speedy-edge` ซึ่ง `hr up -d` เป็นคนสร้าง จึงต้องเปิดระบบ HR ก่อนเสมอ

| ระบบ | โฟลเดอร์ | ชื่อค่าโดเมนใน `/opt/hr/.env.production` | คู่มือ |
| --- | --- | --- | --- |
| การตลาด | `/opt/marketing` | `MARKETING_DOMAIN` | `docs/deploy.md` ใน repo Marketting |
| หน้ารวม | `/opt/portal` | `PORTAL_DOMAIN` | `README.md` ใน repo speedy-portal |
| สต็อคสินค้า | `/opt/stock` | `STOCK_DOMAIN` | `docs/INSTALL-HR-SERVER.md` ใน repo stockProgram |

ทำทีละระบบตามลำดับนี้:

1. ชี้ DNS ของโดเมนใหม่มาที่ IP ของ server แล้วตรวจด้วย `nslookup` (ใส่โดเมนก่อนที่ DNS จะชี้ถูก HTTPS จะขอไม่ผ่าน)
2. เปิดระบบนั้นตามคู่มือของมัน
3. ใส่โดเมนใน `/opt/hr/.env.production` แล้วรัน `hr up -d` (มีแค่ `caddy` ที่เริ่มใหม่ เว็บสะดุดไม่กี่วินาที)

อัปเดตหรือปิดระบบการตลาด/หน้ารวมไม่กระทบการทำงานของระบบ HR (ระหว่างที่การตลาดปิด HR ยังเห็นข้อมูลหน่วยงาน แต่เปิดไฟล์ TOR ไม่ได้) แต่ถ้าสั่ง `hr down` ทุกเว็บจะเข้าไม่ได้ เพราะ `caddy` หยุดด้วย

### เชื่อมข้อมูลหน่วยงานลูกค้ากับระบบการตลาด

การตลาดกรอกหน่วยงานลูกค้าที่ระบบการตลาด ข้อมูลเข้าระบบ HR เองภายในไม่กี่วินาที HR ดูและเลือกใช้ได้แต่แก้ไม่ได้
ตั้งครั้งเดียวหลังเปิดระบบการตลาดแล้ว:

1. สร้างรหัส: `openssl rand -hex 32` (ห้ามส่งให้ใคร)
2. ใส่บรรทัด `INTERNAL_API_TOKEN=<รหัส>` **ค่าเดียวกัน** ใน `/opt/hr/.env.production` และ `/opt/marketing/.env.production`
3. รัน `hr up -d` แล้ว `hr up -d --force-recreate caddy` แล้ว `mk up -d`
4. ลองเพิ่มหน่วยงานที่ระบบการตลาด แล้วเปิดหน้า "หน่วยงานลูกค้า" ใน HR ต้องเห็นภายใน 1 นาที
   ถ้าไม่เห็น ดู `mk logs marketing | grep hr-sync` (`HR ตอบ 401` = รหัสสองที่ไม่ตรงกัน)

หน่วยงานเดิมใน HR ไม่ถูกลบ จะมีป้าย "ข้อมูลเดิมใน HR"

**หลังกู้ระบบ HR จาก backup** ให้การตลาดส่งข้อมูลมาใหม่ทั้งหมด: `sudo bash /opt/marketing/scripts/resync-hr.sh`
