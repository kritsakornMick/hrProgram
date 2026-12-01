import { A4Sheet, Blank } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDateFull } from "@/lib/dates"
import { formatNationalId } from "@/lib/format"
import type { GuaranteeContractInput } from "./schema"

/*
 * สัญญาค้ำประกันบุคคลเข้าทำงาน (1 หน้า A4) ตามแบบฟอร์ม rpt ของ Access ที่ HR ส่งมา
 * ใช้ทั้งตัวอย่างข้างฟอร์ม (อัปเดตทันทีที่พิมพ์), หน้าพิมพ์ /guarantee-contracts/[id]/print และหน้า /documents
 * ไม่มี hook / ไม่ดึงข้อมูลเอง ทุกช่องมาจาก values (ค่าในฟอร์ม)
 *
 * TODO(HR): ภาพแบบฟอร์มถูกตัดด้านขวาเกือบทุกบรรทัด คำที่ขาดเรียบเรียงต่อให้ครบ (ระบุใน comment แต่ละข้อ)
 *   ต้องเทียบกับสัญญาจริงที่พิมพ์จาก Access ยืนยันแล้วให้ลบ <DraftNotice> ด้านล่าง
 *   - ข้อ 1 ในภาพเป็น "ตามที่ "บริษัท" [ช่อง]" เติม "ได้รับ" ให้เป็นประโยค และช่องหลัง "เข้าทำงานใน "บริษัท"" ใช้ตำแหน่ง
 *   - ข้อ 2 บรรทัดที่ 2 มีช่องว่างหลัง "ความประมาทเลินเล่อ และ/หรือ" ใช้ข้อความ "โดยทุจริต"
 *   - ลงชื่อ 3 ช่อง ภาพตัดชื่อบทบาทออก ใช้ ผู้ค้ำประกัน / พยาน / พยาน
 */

export function GuaranteeContractDocument({
  values,
  size,
  isPrint = false,
}: {
  /** ลำดับที่สัญญา (เลขที่สัญญาพิมพ์จากช่อง "เลขที่สัญญา" เก็บไว้ให้ผู้เรียกใช้เหมือนเดิม) */
  no: number | null
  values: GuaranteeContractInput
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const guarantorId = values.guarantorNationalId ? formatNationalId(values.guarantorNationalId) : ""
  const employeeId = values.employeeNationalId ? formatNationalId(values.employeeNationalId) : ""

  return (
    <>
      {!isPrint && (
        <DraftNotice>
          ภาพแบบฟอร์มจาก Access ถูกตัดด้านขวาเกือบทุกบรรทัด ข้อความส่วนที่ขาดเรียบเรียงต่อให้ครบประโยค
          ต้องเทียบกับสัญญาจริงจาก HR ก่อนให้ผู้ค้ำประกันลงนาม
        </DraftNotice>
      )}
      {/* ขอบซ้าย/ขวาแคบ (~12 มม.) และตัวอักษรเล็กกว่าเอกสารอื่นเล็กน้อย ให้จบ 1 หน้าเหมือน Access */}
      <A4Sheet size={size} className="flex flex-col px-[calc(var(--mm)*14)]">
        <div className="text-[0.9em] leading-[1.7]">
          <h2 className="mt-[0.5em] text-center text-[1.3em] leading-snug font-bold">สัญญาค้ำประกันบุคคลเข้าทำงาน</h2>

          {/* เลขที่ / ทำที่ / วันที่ ชิดขวา หัวข้อชิดขวาหน้าช่อง */}
          <div className="mt-[0.3em] ml-auto grid w-fit grid-cols-[auto_auto] items-baseline gap-x-[0.3em]">
            <span className="text-right">เลขที่สัญญาฯ</span>
            <Blank value={values.contractNo} width={9} />
            <span className="text-right">ทำที่</span>
            <Blank value={values.place} width={13} />
            <span className="text-right">วันที่</span>
            <Blank value={formatThaiDateFull(values.contractDate)} width={11} />
          </div>

          {/* [จ้า] [ยุ] [น] [ลขที่] [ขวง] [เขต] [ด] [พท์] [กัน" ขอทำสัญญาค้ำ] [ห้ไว้แก่] [ท] */}
          <p className="mt-[0.4em] indent-[3em]">
            ข้าพเจ้า
            <Blank value={values.guarantorName} width={14} />
            อายุ
            <Blank value={values.guarantorAge} width={3} />
            ปี บัตรประชาชน
            <Blank value={guarantorId} width={10} />
            อยู่บ้านเลขที่
            <Blank value={values.addressNo} width={5} />
            หมู่
            <Blank value={values.moo} width={3} />
            ถนน
            <Blank value={values.road} width={7} />
            ตำบล-แขวง
            <Blank value={values.subdistrict} width={7} />
            อำเภอ-เขต
            <Blank value={values.district} width={7} />
            จังหวัด
            <Blank value={values.province} width={7} />
            โทรศัพท์
            <Blank value={values.guarantorPhone} width={7} />
            ซึ่งต่อไปนี้ในสัญญานี้เรียกว่า “ผู้ค้ำประกัน” ขอทำสัญญาค้ำประกันฉบับนี้ให้ไว้แก่
            <Blank value={values.companyName} width={14} />
            ซึ่งต่อไปในสัญญานี้จะเรียกว่า “บริษัท”
          </p>

          {/* [ยุ] [น] [ขที่] [ขวง] [เขต] [ด] [พท์] [วันที่] [นผู้ค้ำประกัน] [พ] [อด] */}
          <p className="indent-[3em]">
            ข้อ 1. ตามที่ “บริษัท” ได้รับ
            <Blank value={values.employeeName} width={14} />
            อายุ
            <Blank value={values.employeeAge} width={3} />
            ปี บัตรประชาชน
            <Blank value={employeeId} width={10} />
            บ้านเลขที่
            <Blank value={values.employeeAddressNo} width={5} />
            หมู่
            <Blank value={values.employeeMoo} width={3} />
            ถนน
            <Blank value={values.employeeRoad} width={7} />
            ตำบล-แขวง
            <Blank value={values.employeeSubdistrict} width={7} />
            อำเภอ-เขต
            <Blank value={values.employeeDistrict} width={7} />
            จังหวัด
            <Blank value={values.employeeProvince} width={7} />
            โทรศัพท์
            <Blank value={values.employeePhone} width={7} />
            เข้าทำงานใน “บริษัท” ในตำแหน่ง
            <Blank value={values.employeePosition} width={10} />
            ตั้งแต่วันที่
            <Blank value={formatThaiDateFull(values.employeeStartDate)} width={10} />
            นั้น ข้าพเจ้ายินยอมผูกพันตัวเป็นผู้ค้ำประกัน
            <Blank value={values.employeeName} width={14} />
            ในสภาพลูกจ้างของ “บริษัท” โดยตลอด
          </p>

          {/* [บข้อบังคับ หรือคำสั่งของ] [ละ/หรือโดยทุจริต] [ริษัท"] [การปฏิบัติงานตามปกติ] */}
          <p className="indent-[3em]">
            ข้อ 2. ข้าพเจ้ายอมรับรู้และยินดีรับผิดชอบต่อความเสียหายใดๆ อันเกิดกับการกระทำผิดระเบียบข้อบังคับ หรือคำสั่งของ
            ผู้บังคับบัญชา และ/หรือความประมาทเลินเล่อ และ/หรือโดยทุจริต ที่เกิดแก่ “บริษัท” และ/หรือบุคคลภายนอก ทั้งนี้
            เฉพาะกรณีที่เกิดความเสียหายจากเหตุนอกเหนือจากการปฏิบัติงานตามปกติ
          </p>

          {/* [ยหายให้แก่ "บริษัท" และ/หรือบุคคล] [นการเรียกร้องค่าเสียหายจนครบถ้วน] */}
          <p className="indent-[3em]">
            ข้อ 3. หากความเสียหายดังกล่าว สามารถประเมินเป็นมูลค่าได้ ข้าพเจ้ายอมเป็นผู้ชดใช้ค่าเสียหายให้แก่ “บริษัท”
            และ/หรือบุคคลภายนอก ภายในวงเงินตามประเมิน พร้อมดอกเบี้ย ค่าปรับ (ถ้ามี) รวมถึงภาระค่าใช้จ่ายอื่นใดในการเรียกร้องค่าเสียหายจนครบถ้วน
          </p>

          {/* [มเป็นผู้ค้ำประกัน] [นตลอดระยะเวลาที่] */}
          <p className="indent-[3em]">
            ข้อ 4. ข้าพเจ้ายินยอมเป็นผู้ค้ำประกัน
            <Blank value={values.employeeName} width={12} />
            โดยจะไม่เพิกถอนประกันตลอดระยะเวลาที่
            <Blank value={values.employeeName} width={12} />
            ยังคงสถานภาพลูกจ้างของ “บริษัท”
          </p>

          {/* [นว่าถูกต้องตรงตามความประสงค์ทุกประการ จึงลงลายมือชื่อไว้] [คัญ] */}
          <p className="indent-[3em]">
            ข้าพเจ้า “ผู้ค้ำประกัน” ได้อ่านและเข้าใจข้อความในสัญญาค้ำประกันฉบับนี้โดยตลอดแล้ว
            เห็นว่าถูกต้องตรงตามความประสงค์ทุกประการ จึงลงลายมือชื่อไว้เป็นสำคัญ
          </p>

          {/* ลงชื่อ 3 ช่องเรียงลงมา ค่อนไปทางซ้ายเหมือน Access */}
          <div className="mt-[3.2em] ml-[18%] space-y-[3em]">
            <SignLine role="ผู้ค้ำประกัน" name={values.guarantorName} />
            <SignLine role="พยาน" />
            <SignLine role="พยาน" />
          </div>

          <div className="mt-[2em] border border-current px-[0.6em] py-[0.2em] text-[0.95em]">
            <p>
              เอกสารที่ต้องแนบ <span className="ml-[0.5em]">1. สำเนาบัตรประชาชน / สำเนาบัตรข้าราชการ และสำเนาทะเบียนบ้านผู้ค้ำประกัน</span>
            </p>
            <p className="pl-[7.3em]">2. หนังสือรับรองเงินเดือน / สลิปเงินเดือนฉบับล่าสุด ที่ออกโดยหน่วยงานต้นสังกัด</p>
          </div>
        </div>
      </A4Sheet>
    </>
  )
}

/** ลงชื่อ ........ บทบาท / (ชื่อ) */
function SignLine({ role, name }: { role: string; name?: string }) {
  return (
    <div className="w-fit text-center">
      <p>
        ลงชื่อ <span className="inline-block w-[13em] border-b border-dotted border-current" /> {role}
      </p>
      <p>
        (<span className="inline-block min-w-[12em] px-[0.3em]">{name || " "}</span>)
      </p>
    </div>
  )
}
