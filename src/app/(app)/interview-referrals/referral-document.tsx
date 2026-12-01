import { A4Sheet, Blank } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDateFull } from "@/lib/dates"
import { formatNationalId } from "@/lib/format"
import type { ReferralInput } from "./schema"
import type { ReferralParties } from "./types"

/*
 * หนังสือส่งตัวพนักงานเพื่อเข้าสัมภาษณ์ (1 หน้า A4) ตามแบบฟอร์ม rpt ของ Access ที่ HR ส่งมา
 * ใช้ทั้งตัวอย่างข้างฟอร์ม (อัปเดตทันทีที่พิมพ์), หน้าพิมพ์ /interview-referrals/[id]/print และหน้า /documents
 * ไม่มี hook / ไม่ดึงข้อมูลเอง ทุกช่องมาจาก values (ค่าในฟอร์ม) ยกเว้นท้ายกระดาษ (โทรศัพท์/โทรสารบริษัท)
 *
 * TODO(HR): ภาพแบบฟอร์มถูกตัดด้านขวาหลายบรรทัด คำที่ขาดเรียบเรียงต่อให้ครบ (ระบุใน comment แต่ละย่อหน้า)
 *   ต้องเทียบกับหนังสือจริงที่พิมพ์จาก Access ยืนยันแล้วให้ลบ <DraftNotice> ด้านล่าง
 *   - เลขที่หนังสือใน Access จัดรูปแบบเป็น "xx-xx-####" ตอนนี้พิมพ์ตามที่กรอกในช่อง "เลขที่หนังสือ"
 *   - บรรทัดใต้ลายเซ็นใช้ตำแหน่งของพนักงานผู้ทำหนังสือ (ภาพแสดง "...หน้าที่ฝ่ายบุคคล")
 * TODO(Tech Lead, ขั้น 2): ส่วนบนเว้นที่ไว้สำหรับรูปหัวกระดาษ (company.headerImage) หลังทำ module เก็บไฟล์
 */

export function ReferralDocument({
  values,
  parties,
  issuer,
  size,
  isPrint = false,
}: {
  /** ลำดับที่หนังสือ (แบบฟอร์ม Access ไม่พิมพ์ลำดับที่ เก็บไว้ให้ผู้เรียกใช้เหมือนเดิม) */
  no: number | null
  values: ReferralInput
  /** ใช้เฉพาะท้ายกระดาษ (โทรศัพท์/โทรสารของบริษัท) ยังไม่เลือก = null */
  parties: ReferralParties | null
  /** พนักงานผู้ทำหนังสือ (ยังไม่เลือก = null) */
  issuer: { name: string; position: string } | null
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const company = parties?.company

  return (
    <>
      {!isPrint && (
        <DraftNotice>
          ภาพแบบฟอร์มจาก Access ถูกตัดด้านขวาบางบรรทัด ข้อความส่วนที่ขาดเรียบเรียงต่อให้ครบประโยค ต้องเทียบกับหนังสือจริงจาก HR
        </DraftNotice>
      )}
      <A4Sheet size={size} className="flex flex-col">
        {/* เว้นที่ส่วนบนไว้สำหรับหัวกระดาษ เหมือน Access */}
        <h2 className="mt-[2.5em] mb-[2.5em] text-center text-[1.25em] leading-snug font-bold">
          หนังสือส่งตัวพนักงานเพื่อเข้าสัมภาษณ์
        </h2>

        <div className="flex flex-wrap items-baseline justify-between gap-x-[1em]">
          <p>
            เลขที่หนังสือ
            <Blank value={values.letterNo} width={9} />
          </p>
          <p>
            วันที่
            <Blank value={formatThaiDateFull(values.documentDate)} width={11} />
          </p>
        </div>
        <p>
          <span className="inline-block w-[3.5em]">เรื่อง</span>
          ขอจัดส่งพนักงานเข้าสัมภาษณ์
        </p>
        <p className="mb-[1em]">
          <span className="inline-block w-[3.5em]">เรียน</span>
          <Blank value={values.addressedTo} width={18} />
        </p>

        {/* [มภาษณ์ ตำแหน่ง] [ยงาน] [ยดดังนี้] */}
        <p className="indent-[3em]">
          <Blank value={values.companyName} width={16} />
          มีความประสงค์ขอจัดส่งพนักงาน เพื่อเข้าสัมภาษณ์ ตำแหน่ง
          <Blank value={values.position} width={10} />
          ประจำที่หน่วยงาน
          <Blank value={values.customerName} width={14} />
          โดยมีรายละเอียดดังนี้
        </p>

        <dl className="my-[1em] grid grid-cols-[8.5em_minmax(0,1fr)] gap-x-[0.8em] pl-[3em]">
          <Detail label="ชื่อ" value={values.employeeName} />
          <Detail label="ที่อยู่" value={values.employeeAddress} />
          <Detail
            label="เลขที่บัตรประชาชน"
            value={values.employeeNationalId ? formatNationalId(values.employeeNationalId) : ""}
          />
          <Detail label="อายุ" value={values.employeeAge ? `${values.employeeAge} ปี` : ""} />
          <Detail label="วุฒิการศึกษา" value={values.educationLevel} />
          <Detail label="หมายเลขโทรศัพท์" value={values.employeePhone} />
        </dl>

        {/* [ระเบียบ] [เรียบร้อยแล้ว] */}
        <p className="indent-[3em]">
          ทั้งนี้พนักงานได้รับทราบและเข้าใจ ในหน้าที่ตามตำแหน่งงาน รวมถึงกฎระเบียบของทางบริษัทฯ เป็นที่เรียบร้อยแล้ว
        </p>

        {/* [รดพิจารณา] */}
        <p className="mt-[1em] indent-[3em]">จึงเรียนมาเพื่อโปรดพิจารณา</p>

        <div className="mt-[1.5em] ml-auto w-1/2 text-center">
          <p>ขอแสดงความนับถือ</p>
          <p className="mt-[3em]">
            (<Blank value={issuer?.name} width={12} />)
          </p>
          <p>{issuer?.position || <Blank width={12} />}</p>
        </div>

        {/* ท้ายกระดาษ: ช่องทางติดต่อฝ่ายบุคคล (เบอร์ของบริษัทที่หน่วยงานสังกัด) */}
        <footer className="mt-auto pt-[2em] text-[0.9em] leading-snug font-bold">
          <p>ฝ่ายบุคคล</p>
          <p>โทรศัพท์ : {company?.phone || "-"}</p>
          <p>โทรสาร : {company?.fax || "-"}</p>
        </footer>
      </A4Sheet>
    </>
  )
}

/** 1 บรรทัดในรายละเอียดพนักงาน: หัวข้อ + ค่า (ขีดเส้นจุด) */
function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <>
      <dt className="whitespace-nowrap">{label}</dt>
      <dd className="min-w-0 border-b border-dotted border-current px-[0.3em] leading-[1.45]">{value || " "}</dd>
    </>
  )
}
