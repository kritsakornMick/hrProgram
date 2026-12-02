/**
 * ข้อมูลทดลอง 5 คน สำหรับ demo บน server (ข้อมูลปลอมทั้งหมด)
 *
 * ต่างจาก prisma/seed.ts: ไม่ลบข้อมูลเดิม ไม่สร้างผู้ใช้ เพิ่มเฉพาะชุดทดลอง และลบออกได้เฉพาะชุดทดลอง
 * จำชุดทดลองจาก: เลขบัตรประชาชน (ขึ้นต้น 99999 ไม่ใช่เลขที่ออกจริง), รหัสบริษัท DEMO, รหัสพนักงาน DEMO01
 * และชื่อหน่วยงานลูกค้าตามรายการด้านล่าง
 *
 * รัน (บน server ดู docs/deploy.md):
 *   เพิ่ม:  npx tsx scripts/demo-data.ts
 *   ลบ:    npx tsx scripts/demo-data.ts --remove     (ต้องลบก่อนเริ่มใส่ข้อมูลจริง)
 *
 * ผู้สมัคร 5 คนอยู่คนละขั้น จะได้ลองกดต่อได้ทุกเมนู:
 *   1. สมัครแล้ว ยังไม่ตรวจเอกสาร
 *   2. ตรวจเอกสารแล้ว ยังขาดเอกสาร
 *   3. ตรวจเอกสารครบ ยังไม่สัมภาษณ์
 *   4. สัมภาษณ์ผ่าน ยังไม่ทำหนังสือ (ลองทำหนังสือส่งตัว/สัญญาเองได้)
 *   5. สัมภาษณ์ผ่าน และมีหนังสือ/สัญญาครบทุกแบบ
 */
import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../src/generated/prisma/client"

const COMPANY_CODE = "DEMO"
const STAFF_CODE = "DEMO01"
const CUSTOMER_NAMES = ["หน่วยงานทดลอง ก", "หน่วยงานทดลอง ข"]

/** เลขบัตรประชาชนปลอมที่ผ่าน checksum: ขึ้นต้น 99999 (ไม่ใช่เลขที่ออกจริง) */
function demoNationalId(n: number) {
  const digits = `99999${String(n).padStart(7, "0")}`.split("").map(Number)
  const sum = digits.reduce((acc, d, i) => acc + d * (13 - i), 0)
  return digits.join("") + String((11 - (sum % 11)) % 10)
}

const DEMO_IDS = [1, 2, 3, 4, 5].map(demoNationalId)

/** วันที่ (เที่ยงคืน UTC) นับจากวันนี้ ใช้กับช่อง @db.Date */
function day(offset: number) {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + offset)
  return d
}

const PEOPLE = [
  { title: "นาย", name: "สมมติ ทดลองดี", position: "พนักงานขับรถ", education: "ม.6", province: "นนทบุรี" },
  { title: "นางสาว", name: "ตัวอย่าง ใจงาม", position: "ธุรการ", education: "ปวส.", province: "ปทุมธานี" },
  { title: "นาย", name: "จำลอง รักงาน", position: "พนักงานคลังสินค้า", education: "ม.3", province: "สมุทรปราการ" },
  { title: "นางสาว", name: "สาธิต มีสุข", position: "พนักงานคัดแยกพัสดุ", education: "ปวช.", province: "กรุงเทพมหานคร" },
  { title: "นาย", name: "ทดสอบ ขยันยิ่ง", position: "พนักงานรักษาความปลอดภัย", education: "ม.6", province: "ชลบุรี" },
] as const

async function add(db: PrismaClient) {
  const existing = await db.applicant.count({ where: { nationalId: { in: DEMO_IDS } } })
  const existingCompany = await db.company.findUnique({ where: { code: COMPANY_CODE } })
  if (existing > 0 || existingCompany) {
    console.error("มีข้อมูลทดลองอยู่แล้ว ถ้าจะสร้างใหม่ให้ลบก่อนด้วย --remove")
    process.exit(1)
  }

  const company = await db.company.create({
    data: {
      code: COMPANY_CODE,
      nameTh: "บริษัท ตัวอย่างทดลอง จำกัด",
      nameEn: "Demo Sample Co., Ltd.",
      address: "99/9 ถนนทดลอง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพมหานคร",
      phone: "020000000",
      fax: "020000001",
      email: "hr@demo.example.com",
    },
  })

  const staff = await db.staff.create({
    data: {
      code: STAFF_CODE,
      name: "เจ้าหน้าที่ทดลอง ระบบ",
      position: "เจ้าหน้าที่ฝ่ายบุคคล",
      department: "ฝ่ายทรัพยากรบุคคล",
      status: "ทำงาน",
      startDate: day(-365),
    },
  })

  const customers = []
  for (const [i, name] of CUSTOMER_NAMES.entries()) {
    customers.push(
      await db.customer.create({
        data: {
          name,
          jobName: i === 0 ? "จ้างเหมาบริการขนส่ง" : "จ้างเหมาบริการรักษาความปลอดภัย",
          status: "ดำเนินการ",
          address: i === 0 ? "นนทบุรี" : "ชลบุรี",
          phone: `02000001${i}`,
          companyId: company.id,
          startDate: day(-200),
          endDate: day(200),
          headcount: 10,
        },
      }),
    )
  }

  for (const [i, p] of PEOPLE.entries()) {
    const step = i + 1
    const applicant = await db.applicant.create({
      data: {
        appliedAt: day(-30 + i * 3),
        position: p.position,
        expectedSalary: 15_000 + i * 1_000,
        fullNameTh: `${p.title}${p.name}`,
        nationalId: DEMO_IDS[i],
        birthDate: new Date(Date.UTC(1990 + i, i, 10 + i)),
        nationality: "ไทย",
        ethnicity: "ไทย",
        religion: "พุทธ",
        addressNo: `${10 + i}/${i + 1}`,
        moo: String(i + 1),
        road: "ทดลอง",
        subdistrict: "ตำบลตัวอย่าง",
        district: "อำเภอตัวอย่าง",
        province: p.province,
        mobilePhone: `08000000${String(step).padStart(2, "0")}`,
        maritalStatus: i % 2 === 0 ? "โสด" : "สมรส",
        educationLevel: p.education,
        emergencyContactName: "ผู้ติดต่อ ทดลอง",
        emergencyContactRelation: "บิดา",
        emergencyContactPhone: "0800000099",
      },
    })
    if (step === 1) continue

    const complete = step !== 2
    const check = await db.documentCheck.create({
      data: {
        applicantId: applicant.id,
        checkedById: staff.id,
        checkedAt: day(-25 + i * 3),
        hasPhoto: true,
        hasIdCard: true,
        hasHouseRegistration: complete,
        hasEducationCert: complete,
        isComplete: complete,
        comment: complete ? null : "รอสำเนาทะเบียนบ้านและวุฒิการศึกษา",
      },
    })
    if (step <= 3) continue

    const start = day(step === 4 ? 7 : -3)
    const interview = await db.interview.create({
      data: {
        documentCheckId: check.id,
        customerId: customers[step === 4 ? 0 : 1].id,
        staffId: staff.id,
        interviewedAt: day(-10 + i),
        result: "ผ่าน",
        position: p.position,
        wageRate: 16_500 + i * 500,
        startDate: start,
        probationStartDate: start,
        probationEndDate: new Date(start.getTime() + 118 * 86_400_000),
        probationDays: 119,
      },
    })
    if (step === 4) continue

    // คนที่ 5: หนังสือ/สัญญาครบทุกแบบ (ช่องข้อมูลผู้สมัครปล่อยว่าง ระบบดึงจากใบสมัครให้เอง)
    await db.interviewReferralLetter.create({
      data: { interviewId: interview.id, letterNo: "DEMO-001", documentDate: day(-12), addressedTo: "ผู้จัดการหน่วยงาน", issuedById: staff.id },
    })
    await db.assignmentLetter.create({
      data: { interviewId: interview.id, letterNo: "DEMO-002", documentDate: day(-4), addressedTo: "ผู้จัดการหน่วยงาน", issuedById: staff.id },
    })
    await db.backgroundCheckAuthorization.create({
      data: { interviewId: interview.id, documentDate: day(-8), granteeName: "เจ้าหน้าที่ทดลอง ระบบ", effectiveDate: day(-8) },
    })
    await db.guaranteeContract.create({
      data: {
        interviewId: interview.id,
        contractDate: day(-4),
        guarantorName: "นายผู้ค้ำ ทดลอง",
        guarantorAge: 52,
        addressNo: "88",
        subdistrict: "ตำบลตัวอย่าง",
        district: "อำเภอตัวอย่าง",
        province: "ชลบุรี",
        guarantorPhone: "0800000088",
      },
    })
    await db.employmentContract.create({ data: { interviewId: interview.id, contractDate: day(-3) } })
  }

  console.log("เพิ่มข้อมูลทดลองเรียบร้อย: ผู้สมัคร 5 คน, บริษัท 1, หน่วยงาน 2, พนักงาน HR 1")
  console.log("ลบออกได้ด้วย: npx tsx scripts/demo-data.ts --remove")
}

async function remove(db: PrismaClient) {
  // ผู้สมัครลบแล้ว การตรวจเอกสาร สัมภาษณ์ หนังสือ และสัญญาของคนนั้นถูกลบตาม (onDelete: Cascade)
  const applicants = await db.applicant.deleteMany({ where: { nationalId: { in: DEMO_IDS } } })
  const company = await db.company.findUnique({ where: { code: COMPANY_CODE }, select: { id: true } })
  const customers = await db.customer.deleteMany({
    where: { name: { in: CUSTOMER_NAMES }, ...(company ? { companyId: company.id } : {}) },
  })
  const companies = await db.company.deleteMany({ where: { code: COMPANY_CODE } })
  const staff = await db.staff.deleteMany({ where: { code: STAFF_CODE } })
  console.log(
    `ลบข้อมูลทดลองแล้ว: ผู้สมัคร ${applicants.count}, หน่วยงาน ${customers.count}, บริษัท ${companies.count}, พนักงาน HR ${staff.count}`,
  )
}

async function main() {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })
  try {
    if (process.argv.includes("--remove")) await remove(db)
    else await add(db)
  } finally {
    await db.$disconnect()
  }
}

main().catch((error) => {
  // เช่น ลบหน่วยงานทดลองไม่ได้เพราะมีการสัมภาษณ์ของผู้สมัครจริงอ้างถึง
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
