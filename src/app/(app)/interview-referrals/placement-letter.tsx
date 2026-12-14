import { A4Sheet, Blank } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDateFull } from "@/lib/dates"
import { formatNationalId } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { ReferralInput } from "./schema"

/** พนักงานผู้ทำหนังสือ (id ใช้ลิงก์ไปอัปโหลดลายเซ็นในหน้าพิมพ์) */
export type LetterIssuer = {
  id?: number
  name: string
  position: string
  signatureUrl?: string | null
}

/*
 * โครงหนังสือส่งตัวพนักงาน ใช้ร่วมกัน 2 แบบ (เข้าสัมภาษณ์ / เข้าปฏิบัติงาน) วางตำแหน่งตามแบบฟอร์ม rpt ใน Access:
 * - หัวเรื่องชิดบน แล้วเว้นที่ว่างก่อนเลขที่หนังสือ
 * - หัวข้อ เรื่อง/เรียน ชิดซ้าย ค่าอยู่คอลัมน์เดียวกัน ย่อหน้าบริษัท/ตำแหน่ง/หน่วยงานเริ่มที่คอลัมน์ค่า
 * - รายละเอียดพนักงานเป็นหัวข้อ + ช่องเส้นประความยาวคงที่ (ไม่ยืดเต็มบรรทัด)
 * - ลงชื่อ: เส้นประ แล้ว (ชื่อ) แล้วตำแหน่ง อยู่ครึ่งขวา
 * - ท้ายกระดาษตัวหนาชิดซ้ายล่าง
 * - ลายเซ็นอิเล็กทรอนิกส์ (signatureUrl): วางรูปบนเส้นลงชื่อ พร้อมข้อความกำกับว่าใช้กับหนังสือนี้เท่านั้น
 * ไม่มี hook / ไม่ดึงข้อมูลเอง
 *
 * TODO(HR): ภาพแบบฟอร์มถูกตัดด้านขวา คำที่ขาดเรียบเรียงต่อให้ครบ ต้องเทียบกับหนังสือจริงที่พิมพ์จาก Access
 *   ยืนยันแล้วให้ลบ <DraftNotice> ด้านล่าง
 *   - เลขที่หนังสือใน Access จัดรูปแบบเป็น "xx-xx-####" ตอนนี้พิมพ์ตามที่กรอกในช่อง "เลขที่หนังสือ"
 * TODO(Tech Lead, ขั้น 2): ส่วนบนเว้นที่ไว้สำหรับรูปหัวกระดาษ (company.headerImage) หลังทำ module เก็บไฟล์
 */

export function PlacementLetter({
  title,
  subject,
  purpose,
  detailsLine3,
  acknowledgementTail,
  values,
  issuer,
  signatureUrl,
  signatureNote,
  footer,
  size,
  isPrint = false,
}: {
  /** หัวเรื่องกลางหน้า */
  title: string
  /** ข้อความหลัง "เรื่อง" */
  subject: string
  /** "เพื่อเข้าสัมภาษณ์" / "เพื่อเข้าปฏิบัติงาน" */
  purpose: string
  /** บรรทัดที่ 3 ของย่อหน้าแรก (ไม่มี = จบบรรทัด 2 ด้วย "โดยมีรายละเอียดดังนี้") */
  detailsLine3?: string
  /** ต่อท้ายย่อหน้า "ทั้งนี้พนักงานได้รับทราบ... เป็นที่เรียบร้อยแล้ว" */
  acknowledgementTail?: React.ReactNode
  values: Omit<ReferralInput, "purpose">
  issuer: LetterIssuer | null
  /** URL รูปภาพลายเซ็นอิเล็กทรอนิกส์ (ส่งมาเมื่อเลือกใช้ลายเซ็นอิเล็กทรอนิกส์และมีไฟล์) */
  signatureUrl?: string | null
  /** ข้อความกำกับใต้ลายเซ็นอิเล็กทรอนิกส์ */
  signatureNote?: string | null
  /** บรรทัดท้ายกระดาษ (ช่องทางติดต่อฝ่ายบุคคล) */
  footer: React.ReactNode[]
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const activeSignatureUrl = signatureUrl ?? null

  return (
    <>
      {!isPrint && (
        <DraftNotice>
          ภาพแบบฟอร์มจาก Access ถูกตัดด้านขวาบางบรรทัด ข้อความส่วนที่ขาดเรียบเรียงต่อให้ครบประโยค ต้องเทียบกับหนังสือจริงจาก HR
        </DraftNotice>
      )}
      {/* ขอบขวาแคบกว่าเอกสารอื่น (~12 มม.) เหมือน Access บรรทัดยาวจึงไม่ตัดขึ้นบรรทัดใหม่ */}
      <A4Sheet size={size} className="flex flex-col pr-[calc(var(--mm)*12)] pl-[calc(var(--mm)*22)]">
      <h2 className="mt-[0.4em] text-center text-[1.2em] leading-snug font-bold">{title}</h2>

      {/* เว้นที่ระหว่างหัวเรื่องกับเลขที่หนังสือเหมือน Access */}
      <div className="mt-[7.5em] flex flex-wrap items-baseline justify-between gap-x-[1em]">
        <p>
          เลขที่หนังสือ
          <Blank value={values.letterNo} width={8} />
        </p>
        <p>
          วันที่
          <Blank value={formatThaiDateFull(values.documentDate)} width={10} />
        </p>
      </div>
      <Row label="เรื่อง">{subject}</Row>
      <Row label="เรียน">
        <Field value={values.addressedTo} width={16} />
      </Row>

      {/* ย่อหน้าแรกเริ่มที่คอลัมน์ค่า (ตรงกับช่อง "เรียน") */}
      <div className="pl-[3em]">
        <p>
          <Field value={values.companyName} width={13} /> มีความประสงค์ขอจัดส่งพนักงาน {purpose} ตำแหน่ง
        </p>
        <p>
          <Field value={values.position} width={10} /> ประจำที่หน่วยงาน <Field value={values.customerName} width={10} />{" "}
          {detailsLine3 ? "โดยมีรายละเอียด" : "โดยมีรายละเอียดดังนี้"}
        </p>
        {detailsLine3 && <p>{detailsLine3}</p>}
      </div>

      <dl className="mt-[1.2em] grid grid-cols-[9.5em_minmax(0,1fr)] pl-[2.5em]">
        <Detail label="ชื่อ" value={values.employeeName} width={13} />
        <Detail label="ที่อยู่" value={values.employeeAddress} width={22} />
        <Detail
          label="เลขที่บัตรประชาชน"
          value={values.employeeNationalId ? formatNationalId(values.employeeNationalId) : ""}
          width={9}
        />
        <Detail label="อายุ" value={values.employeeAge ? `${values.employeeAge} ปี` : ""} width={9} />
        <Detail label="วุฒิการศึกษา" value={values.educationLevel} width={9} />
        <Detail label="หมายเลขโทรศัพท์" value={values.employeePhone} width={9} />
      </dl>

      {/* [ระเบียบ] และส่วนท้ายที่ถูกตัด */}
      <p className="mt-[1.5em] indent-[2em]">
        ทั้งนี้พนักงานได้รับทราบและเข้าใจ ในหน้าที่ตามตำแหน่งงาน รวมถึงกฎระเบียบของทางบริษัทฯ เป็นที่เรียบร้อยแล้ว
        {acknowledgementTail}
      </p>

      {/* [รดพิจารณา] */}
      <p className="mt-[1.5em] indent-[2em]">จึงเรียนมาเพื่อโปรดพิจารณา</p>

      {/* [ขอ]แสดงความนับ[ถือ] / เส้นลงชื่อ / (ชื่อ) / ตำแหน่ง */}
      <div className="mt-[2.5em] ml-auto w-[48%] text-center">
        <p>ขอแสดงความนับถือ</p>
        <div className="relative mx-auto mt-[5.5em] w-[12em] border-b border-dotted border-current">
          {activeSignatureUrl && (
            // ใช้ <img> ธรรมดา: ไฟล์ลายเซ็นอยู่หลัง /files (ต้องล็อกอิน เฉพาะ admin/hr) ถ้าใช้ next/image จะถูกเก็บสำเนาใน cache ของตัวย่อรูป
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeSignatureUrl}
              alt={`ลายเซ็น ${issuer?.name || "ผู้มีอำนาจลงนาม"}`}
              className="pointer-events-none mx-auto -mt-[3.4em] mb-[0.15em] max-h-[3.2em] w-auto object-contain select-none"
            />
          )}
        </div>
        <p>
          (<span className="inline-block min-w-[10em] px-[0.3em]">{issuer?.name || " "}</span>)
        </p>
        <p>{issuer?.position || " "}</p>
        {activeSignatureUrl && signatureNote && (
          <p className="mt-[0.2em] text-[0.72em] leading-tight text-muted-foreground print:text-current">
            {signatureNote}
          </p>
        )}
      </div>

      <footer className="mt-auto pt-[2em] text-[0.9em] leading-snug font-bold">
        {footer.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </footer>
      </A4Sheet>
    </>
  )
}

/** บรรทัด หัวข้อ (คอลัมน์ซ้าย 3em) + ค่า */
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <p>
      <span className="inline-block w-[3em]">{label}</span>
      {children}
    </p>
  )
}

/** ช่องเติมข้อความชิดซ้าย ความยาวขั้นต่ำคงที่ (แบบ textbox ใน Access) */
function Field({ value, width, className }: { value?: string | null; width: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block max-w-full border-b border-dotted border-current px-[0.3em] align-baseline leading-[1.45] indent-0",
        className,
      )}
      style={{ minWidth: `${width}em` }}
    >
      {value || " "}
    </span>
  )
}

/** 1 บรรทัดในรายละเอียดพนักงาน: หัวข้อ + ช่องความยาวคงที่ */
function Detail({ label, value, width }: { label: string; value?: string | null; width: number }) {
  return (
    <>
      <dt className="whitespace-nowrap">{label}</dt>
      <dd className="min-w-0">
        <Field value={value} width={width} />
      </dd>
    </>
  )
}