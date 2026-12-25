# syntax=docker/dockerfile:1
#
# image สำหรับ server จริง (ดู docs/deploy.md และ docker-compose.prod.yml)
# - runtime: เว็บอย่างเดียว (Next.js standalone) รันด้วย user ธรรมดา (ไม่ใช่ root)
# - tools:   มี Prisma CLI / tsx ไว้รัน migration และสคริปต์ เช่นสร้าง admin คนแรก
#            (ใช้ผ่าน docker compose --profile tools run --rm tools ...)

ARG NODE_IMAGE=node:22-bookworm-slim

# ---------- ติดตั้ง dependencies (ทั้งหมด ใช้ตอน build) ----------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# postinstall รัน prisma generate (ต้องมีโฟลเดอร์ prisma ก่อน)
RUN npm ci

# ---------- build เว็บ ----------
FROM deps AS build
COPY . .
# HSTS ใน next.config.ts อ่านค่านี้ตอน build (ตั้งตอนรันอย่างเดียวไม่มีผล)
ARG FORCE_HTTPS=true
ENV FORCE_HTTPS=${FORCE_HTTPS} NODE_ENV=production
RUN npm run build

# ---------- เครื่องมือ: migration + สคริปต์ ----------
FROM deps AS tools
COPY . .
ENV NODE_ENV=production TZ=Asia/Bangkok
CMD ["npx", "prisma", "migrate", "deploy"]

# ---------- เว็บที่รันจริง ----------
FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    TZ=Asia/Bangkok \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    UPLOAD_DIR=/data/uploads

RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng tesseract-ocr-tha poppler-utils \
       qpdf libjpeg-turbo-progs \
    && rm -rf /var/lib/apt/lists/*

# โฟลเดอร์ไฟล์อัปโหลดเป็นของ user node (volume ที่สร้างครั้งแรกจะได้เจ้าของตามนี้)
RUN mkdir -p /data/uploads && chown -R node:node /data

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

USER node
EXPOSE 3000

# ตรวจว่า Next.js เชื่อมต่อ PostgreSQL ได้ ดู src/app/api/health/route.ts
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health',{redirect:'error'}).then(async r=>process.exit(r.status===200&&(await r.text())==='ok'?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
