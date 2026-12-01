import dayjs from "dayjs"
import { A4Sheet, Blank, DocTitle, Signature } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDateFull } from "@/lib/dates"
import { SITE } from "@/lib/site"
import type { GuaranteeContractInput } from "./schema"
import type { GuaranteeContractParties } from "./types"

/*
 * สัญญาค้ำประกันบุคคลเข้าทำงาน (1 หน้า A4)
 * ใช้ทั้งตัวอย่างข้างฟอร์ม, หน้าพิมพ์ /guarantee-contracts/[id]/print และหน้า /documents
 *
 * TODO(HR): ข้อ 2–4 เขียนขึ้นเองชั่วคราว ต้องเปลี่ยนเป็นข้อความจากสัญญาค้ำประกันฉบับจริงของบริษัท
 *   ยืนยันแล้วให้ลบ <DraftNotice> ด้านล่าง
 */

const ID_PATTERN = /^(\d)(\d{4})(\d{5})(\d{2})(\d)$/

/** 1234567890123 → 1-2345-67890-12-3 */
function formatNationalId(value: string) {
  return value.replace(ID_PATTERN, "$1-$2-$3-$4-$5")
}

/** อายุเป็นปีเต็ม ณ วันที่ทำสัญญา (ยังไม่ระบุวันที่ = วันนี้) */
function ageOn(birthDate: string, onDate: string) {
  if (!birthDate) return ""
  const birth = dayjs(birthDate)
  const at = onDate ? dayjs(onDate) : dayjs()
  if (!birth.isValid() || !at.isValid()) return ""
  const years = at.diff(birth, "year")
  return years >= 0 ? String(years) : ""
}

export function GuaranteeContractDocument({
  no,
  values,
  parties,
  size,
  isPrint = false,
}: {
  no: number | null
  values: GuaranteeContractInput
  parties: GuaranteeContractParties | null
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const companyName = parties?.company?.nameTh ?? SITE.companyName
  const guarantorId = values.guarantorNationalId ? formatNationalId(values.guarantorNationalId) : ""
  const app = parties?.applicant
  const applicantId = app?.nationalId ? formatNationalId(app.nationalId) : ""
  const applicantAge = app ? ageOn(app.birthDate, values.contractDate) : ""

  return (
    <>
      {!isPrint && (
        <DraftNotice>
          ข้อ 2–4 เป็นข้อความชั่วคราว ต้องเปลี่ยนเป็นข้อความจากสัญญาค้ำประกันฉบับจริงก่อนให้ผู้ค้ำประกันลงนาม
        </DraftNotice>
      )}
      <A4Sheet size={size}>
        <DocTitle>สัญญาค้ำประกันบุคคลเข้าทำงาน</DocTitle>

        <div className="mb-[1.2em] ml-auto w-fit">
          <p>
            เลขที่สัญญาฯ
            <Blank value={no ? `GC-${String(no).padStart(4, "0")}` : ""} width={8} />
          </p>
          <p>
            ทำที่
            <Blank value={companyName} width={16} />
          </p>
          <p>
            วันที่
            <Blank value={formatThaiDateFull(values.contractDate)} width={12} />
          </p>
        </div>

        <p className="indent-[3em]">
          ข้าพเจ้า
          <Blank value={values.guarantorName} width={15} />
          อายุ
          <Blank value={values.guarantorAge} width={3} />
          ปี บัตรประชาชนเลขที่
          <Blank value={guarantorId} width={11} />
          อยู่บ้านเลขที่
          <Blank value={values.addressNo} width={4} />
          หมู่ที่
          <Blank value={values.moo} width={3} />
          ถนน
          <Blank value={values.road} width={7} />
          ตำบล/แขวง
          <Blank value={values.subdistrict} width={7} />
          อำเภอ/เขต
          <Blank value={values.district} width={7} />
          จังหวัด
          <Blank value={values.province} width={7} />
          โทรศัพท์
          <Blank value={values.guarantorPhone} width={8} />
          ซึ่งต่อไปนี้ในสัญญานี้เรียกว่า <strong>“ผู้ค้ำประกัน”</strong> ขอทำหนังสือสัญญาค้ำประกันฉบับนี้ให้ไว้แก่
          <Blank value={companyName} width={16} />
          ซึ่งต่อไปนี้ในสัญญานี้เรียกว่า <strong>“บริษัท”</strong>
        </p>

        <p className="mt-[1em] indent-[3em]">
          <strong>ข้อ 1.</strong> ตามที่บริษัทได้ตกลงรับ
          <Blank value={app?.fullName} width={15} />
          อายุ
          <Blank value={applicantAge} width={3} />
          ปี บัตรประชาชนเลขที่
          <Blank value={applicantId} width={11} />
          อยู่บ้านเลขที่
          <Blank value={app?.addressNo} width={4} />
          หมู่ที่
          <Blank value={app?.moo} width={3} />
          ถนน
          <Blank value={app?.road} width={7} />
          ตำบล/แขวง
          <Blank value={app?.subdistrict} width={7} />
          อำเภอ/เขต
          <Blank value={app?.district} width={7} />
          จังหวัด
          <Blank value={app?.province} width={7} />
          โทรศัพท์
          <Blank value={app?.phone} width={8} />
          เข้าทำงานในบริษัทตั้งแต่วันที่
          <Blank value={formatThaiDateFull(app?.startDate)} width={10} />
          นั้น ข้าพเจ้ายินยอมเข้าเป็นผู้ค้ำประกันการทำงานของ
          <Blank value={app?.fullName} width={15} />
          ในสภาพลูกจ้างของบริษัทโดยตลอด
        </p>

        {/* TODO(HR): ข้อ 2 แต่งขึ้นเองชั่วคราว รอข้อความสัญญาค้ำประกันจริงจาก HR */}
        <p className="mt-[1em] indent-[3em]">
          <strong>ข้อ 2.</strong> ข้าพเจ้ายอมรับรู้และยินดีรับผิดชอบต่อความเสียหายใดๆ อันเกิดกับการกระทำผิดระเบียบข้อบังคับของบริษัท
          ความประมาทเลินเล่อ และ/หรือโดยทุจริตที่เกิดแก่บริษัท และ/หรือบุคคลภายนอก ทั้งนี้ เฉพาะความเสียหายอันเกิดจากเหตุนอกเหนือจากการปฏิบัติงานตามสมควร
        </p>

        {/* TODO(HR): ข้อ 3 แต่งขึ้นเองชั่วคราว รอข้อความสัญญาค้ำประกันจริงจาก HR */}
        <p className="mt-[1em] indent-[3em]">
          <strong>ข้อ 3.</strong> หากความเสียหายดังกล่าวสามารถประเมินเป็นมูลค่าได้ ข้าพเจ้ายอมเป็นผู้ชดใช้ค่าเสียหายตามมูลค่านั้นให้แก่บริษัท
          พร้อมดอกเบี้ย ค่าปรับ (ถ้ามี) รวมถึงภาระค่าใช้จ่ายอื่นใดในระหว่างดำเนินการเรียกร้องค่าเสียหายจนครบถ้วน
        </p>

        {/* TODO(HR): ข้อ 4 แต่งขึ้นเองชั่วคราว รอข้อความสัญญาค้ำประกันจริงจาก HR */}
        <p className="mt-[1em] indent-[3em]">
          <strong>ข้อ 4.</strong> ข้าพเจ้ายินยอมผูกพันตนตามสัญญาค้ำประกันฉบับนี้ โดยจะไม่เพิกถอนประกันตลอดระยะเวลาที่ผู้ถูกค้ำประกันยังคงสถานภาพลูกจ้างของบริษัท
        </p>

        <p className="mt-[1em] indent-[3em]">
          ข้าพเจ้า “ผู้ค้ำประกัน” ได้อ่านและเข้าใจข้อความในสัญญาค้ำประกันฉบับนี้โดยตลอดแล้ว เห็นว่าถูกต้องตรงตามความประสงค์ทุกประการ จึงลงลายมือชื่อไว้เป็นสำคัญต่อหน้าพยาน
        </p>

        <div className="mt-[3em] grid grid-cols-2 gap-x-[2em] gap-y-[2.5em]">
          <Signature role="ผู้ค้ำประกัน" name={values.guarantorName} />
          <Signature role="พยาน" />
          <Signature role="ผู้รับประกัน / บริษัท" />
          <Signature role="พยาน" />
        </div>
      </A4Sheet>
    </>
  )
}
