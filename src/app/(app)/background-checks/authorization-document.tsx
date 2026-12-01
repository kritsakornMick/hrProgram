import { A4Sheet, Blank, Signature } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDateFull } from "@/lib/dates"
import { formatNationalId } from "@/lib/format"
import type { BackgroundCheckInput } from "./schema"
import type { DocumentParties } from "./types"

/*
 * หนังสือมอบอำนาจ + หนังสือยินยอมในการเข้าตรวจดูข้อมูลข่าวสารส่วนบุคคล (ประวัติอาชญากรรม)
 * อยู่ใน 1 หน้า A4 ตามแบบฟอร์ม rpt ของ Access ที่ HR ส่งมา
 * ใช้ทั้งตัวอย่างข้างฟอร์ม (อัปเดตทันทีที่พิมพ์), หน้าพิมพ์ /background-checks/[id]/print และหน้า /documents
 * ไม่มี hook / ไม่ดึงข้อมูลเอง รับข้อมูลทั้งหมดทาง props
 *
 * TODO(HR): ภาพแบบฟอร์มถูกตัดด้านขวาเกือบทุกบรรทัด คำที่ขาดเรียบเรียงต่อให้ครบประโยค (ระบุใน comment แต่ละย่อหน้า)
 *   ต้องเทียบกับฉบับจริงที่พิมพ์จาก Access ยืนยันแล้วให้ลบ <DraftNotice> ด้านล่าง
 *   - หนังสือมอบอำนาจ: "มอบอำนาจให้ [บริษัท] โดย [ผู้รับมอบ]" ตีความจาก "ซึ่งเป็นผู้มีอำนาจลงนามผูกพันบริษัท"
 *     ใช้ชื่อบริษัทเดียวกับ "ทำที่" ถ้าไม่ใช่ต้องเพิ่มช่องในฟอร์ม
 *   - ช่อง "มอบอำนาจเพื่อ" (purpose) ถ้ากรอกจะแทนข้อความเรื่องที่มอบอำนาจ ถ้าไม่กรอกใช้ข้อความตามแบบฟอร์ม
 */

/** ข้อความเรื่องที่มอบอำนาจตามแบบฟอร์ม (ใช้เมื่อไม่ได้กรอก "มอบอำนาจเพื่อ") */
const DEFAULT_PURPOSE =
  "ติดต่อ ยื่น ส่ง เอกสารที่เกี่ยวกับหนังสือขอตรวจสอบประวัติอาชญากรรม และรับเอกสารผลตรวจสอบประวัติอาชญากรรมของข้าพเจ้า กับกองทะเบียนประวัติอาชญากร สำนักงานตำรวจแห่งชาติ"

function SectionTitle({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-[0.4em] text-center">
      <h2 className="text-[1.25em] leading-snug font-bold underline underline-offset-[0.2em]">{children}</h2>
      {sub && <p className="font-bold">{sub}</p>}
    </div>
  )
}

function PlaceAndDate({ place, date }: { place?: string; date: string }) {
  return (
    <div className="mb-[0.5em] ml-auto w-fit">
      <p>
        ทำที่
        <Blank value={place} width={14} />
      </p>
      <p>
        วันที่
        <Blank value={formatThaiDateFull(date)} width={14} />
      </p>
    </div>
  )
}

export function AuthorizationDocument({
  values,
  parties,
  size,
  isPrint = false,
}: {
  /** เลขที่หนังสือ (แบบฟอร์ม Access ไม่พิมพ์เลขที่ เก็บไว้ให้ผู้เรียกใช้เหมือนเดิม) */
  no: number | null
  values: BackgroundCheckInput
  /** ข้อมูลจากการสัมภาษณ์ที่เลือก (ยังไม่เลือก = null แสดงช่องว่าง) */
  parties: DocumentParties | null
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const g = parties?.grantor
  const grantorId = g?.nationalId ? formatNationalId(g.nationalId) : ""
  const granteeId = values.granteeNationalId ? formatNationalId(values.granteeNationalId) : ""
  const purpose = values.purpose.trim() || DEFAULT_PURPOSE

  return (
    <>
      {!isPrint && (
        <DraftNotice>
          ภาพแบบฟอร์มจาก Access ถูกตัดด้านขวาหลายบรรทัด ข้อความส่วนที่ขาดเรียบเรียงต่อให้ครบประโยค ต้องเทียบกับฉบับจริงจาก HR ก่อนให้ลงนาม
        </DraftNotice>
      )}
      <A4Sheet size={size}>
        {/* 2 หนังสือใน 1 หน้าเหมือน Access: ตัวอักษรเล็กกว่าเอกสารอื่น */}
        <div className="text-[0.86em] leading-[1.5]">
          {/* ---------------- หนังสือมอบอำนาจ ---------------- */}
          <SectionTitle>หนังสือมอบอำนาจ</SectionTitle>
          <PlaceAndDate place={parties?.place} date={values.documentDate} />

          {/* [อายุ] [จให้] [ย] [ประชาชน] [นาจลง] [บประ] [าชญากร] [ว] */}
          <p className="indent-[3em]">
            ข้าพเจ้า
            <Blank value={g?.fullName} width={13} />
            หมายเลขบัตรประจำตัวประชาชน
            <Blank value={grantorId} width={10} />
            ออกให้
            <Blank value={values.grantorIdIssuedBy} width={8} />
            วันที่หมดอายุ
            <Blank value={formatThaiDateFull(g?.idCardExpiresAt)} width={8} />
            มอบอำนาจให้
            <Blank value={parties?.place} width={13} />
            โดย
            <Blank value={values.granteeName} width={12} />
            หมายเลขบัตรประจำตัวประชาชน
            <Blank value={granteeId} width={10} />
            ออกให้
            <Blank value={values.granteeIdIssuedBy} width={8} />
            วันที่หมดอายุ
            <Blank value={formatThaiDateFull(values.granteeIdExpiresAt)} width={8} />
            ซึ่งเป็นผู้มีอำนาจลงนามผูกพันบริษัทให้กระทำการแทน ในการ{purpose} ตามที่ได้มอบอำนาจนี้
            และดำเนินการอื่นใดในส่วนที่เกี่ยวข้องกับเรื่องดังกล่าว
          </p>

          {/* [ตั้งแต่วันที่] [่าวจะ] [กพันข้าพเจ้าเสมือนหนึ่งว่าข้าพเจ้าได้] [งสือมอบอำนาจนี้ไว้เป็นสำคัญ] */}
          <p className="indent-[3em]">
            ให้หนังสือมอบอำนาจฉบับนี้มีผลบังคับใช้ตั้งแต่วันที่
            <Blank value={formatThaiDateFull(values.effectiveDate)} width={10} />
            เป็นต้นไป จนกว่าการดำเนินการเกี่ยวกับเรื่องดังกล่าวจะเสร็จการ ซึ่งการใดๆ ที่ผู้รับมอบอำนาจได้กระทำการไปภายใต้หนังสือมอบอำนาจฉบับนี้
            ให้มีผลผูกพันข้าพเจ้าเสมือนหนึ่งว่าข้าพเจ้าได้กระทำการดังกล่าวด้วยตนเองทุกประการ เพื่อเป็นหลักฐานแห่งการนี้
            จึงได้ลงลายมือชื่อในหนังสือมอบอำนาจนี้ไว้เป็นสำคัญ
          </p>

          <div className="mt-[1.2em] grid grid-cols-2 gap-x-[2em] gap-y-[1em]">
            <Signature role="ผู้มอบอำนาจ" name={g?.fullName} />
            <Signature role="ผู้รับมอบอำนาจ" name={values.granteeName} />
            <Signature role="พยาน" />
            <Signature role="พยาน" />
          </div>

          {/* [ละ 1 ฉบับ] [มีพยาน 2 คน] */}
          <p className="mt-[0.6em] text-[0.85em]">
            <strong>หมายเหตุ</strong> กรุณาเขียนให้ชัดเจน พร้อมแนบสำเนาบัตรประจำตัวประชาชนผู้มอบและผู้รับมอบอย่างละ 1 ฉบับ
            <br />
            การมอบอำนาจให้มีพยานอย่างน้อย 1 คน ถ้าผู้มอบอำนาจพิมพ์ลายนิ้วมือ ต้องมีพยาน 2 คน
          </p>

          {/* ---------------- หนังสือยินยอมตรวจประวัติ ---------------- */}
          <div className="mt-[1em] border-t border-dashed border-current pt-[0.8em]">
            <SectionTitle sub="(ผ่านหน่วยงาน/บริษัท)">
              หนังสือยินยอมในการเข้าตรวจดูข้อมูลข่าวสารส่วนบุคคล (ประวัติอาชญากรรม)
            </SectionTitle>
            <PlaceAndDate place={parties?.place} date={values.documentDate} />

            <p className="indent-[3em]">
              ข้าพเจ้า
              <Blank value={g?.fullName} width={13} />
              หมายเลขบัตรประจำตัวประชาชน
              <Blank value={grantorId} width={10} />
              อยู่บ้านเลขที่
              <Blank value={g?.addressNo} width={4} />
              หมู่
              <Blank value={g?.moo} width={3} />
              ถนน
              <Blank value={g?.road} width={7} />
              ตำบล/แขวง
              <Blank value={g?.subdistrict} width={7} />
              อำเภอ/เขต
              <Blank value={g?.district} width={7} />
              จังหวัด
              <Blank value={g?.province} width={7} />
              โทรศัพท์
              <Blank value={g?.phone} width={8} />
            </p>

            {/* [ให้] [ห้างร้าน ตั้งอยู่ ...] [พเจ้าขอ] [ติอาชญากรรม) ของข้าพเจ้าได้] */}
            <p className="indent-[3em]">
              1. ข้าพเจ้ายินยอมให้
              <Blank value={parties?.customer?.name} width={14} />
              ซึ่งเป็นหน่วยงานของรัฐ หรือบริษัท ห้างร้าน ตั้งอยู่
              <Blank value={parties?.customer?.address} width={18} />
              ซึ่งเป็นหน่วยงานที่ข้าพเจ้าขออนุญาต หรือสมัครงาน มีสิทธิ์ดำเนินการใดๆ เข้าตรวจดูข้อมูลข่าวสารส่วนบุคคล
              (ประวัติอาชญากรรม) ของข้าพเจ้าได้
            </p>

            {/* [งทะเบียนประวัติอาชญากร ตรวจ] [เจ้าให้แก่หน่วย] [กับข้อมูลดังกล่าวได้ โดยข้าพเจ้าจะไม่] [และทางปกครอง] */}
            <p className="indent-[3em]">
              2. ข้าพเจ้ายินยอมให้สำนักงานตำรวจแห่งชาติ หรือสำนักงานพิสูจน์หลักฐานตำรวจ หรือกองทะเบียนประวัติอาชญากร
              ตรวจสอบประวัติ ดำเนินการจัดเก็บข้อมูล และลายพิมพ์นิ้วมือของข้าพเจ้า รวมทั้งเปิดเผยข้อมูลของข้าพเจ้าให้แก่หน่วยงานตามข้อ 1
              หรือหน่วยงานที่ข้าพเจ้าสมัครงาน หรือบริษัทที่ข้าพเจ้าใช้บริการ และดำเนินการใดๆ เกี่ยวกับข้อมูลดังกล่าวได้
              โดยข้าพเจ้าจะไม่ฟ้องร้องทั้งในความผิดทางแพ่ง ทางอาญา และทางปกครอง
            </p>

            <p className="indent-[3em]">
              ข้าพเจ้าได้เข้าใจข้อความในหนังสือยินยอมฉบับนี้โดยตลอดแล้ว จึงได้ลงลายมือชื่อไว้เป็นหลักฐาน
            </p>

            <div className="mx-auto mt-[1.2em] w-1/2">
              <Signature role="ผู้ให้ความยินยอม" name={g?.fullName} />
            </div>

            {/* ส่วนท้ายของหมายเหตุถูกตัดในภาพ */}
            <p className="mt-[0.6em] text-[0.85em]">
              <strong>หมายเหตุ</strong> กรุณากรอกรายละเอียดให้ครบถ้วน
            </p>
          </div>
        </div>
      </A4Sheet>
    </>
  )
}
