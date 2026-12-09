import { A4Sheet, Blank, DocTitle, Signature } from "@/components/document/a4-sheet"
import { DraftNotice } from "@/components/document/draft-notice"
import { formatThaiDateFull } from "@/lib/dates"
import { ageText, bahtText, formatNationalId } from "@/lib/format"
import { type AllowanceText, allowancesText, wageUnitText } from "@/app/(app)/interviews/wage"

/*
 * สัญญาจ้างงาน (1 หน้า A4) ตามแบบฟอร์ม rpt-สัญญาจ้างงาน ใน Access ที่ HR ส่งมา
 * ใช้ในหน้า /documents (แบบ "สัญญาจ้างงาน") ทั้งตัวอย่างบนจอและหน้าพิมพ์ ไม่มี hook รับข้อมูลทาง props
 *
 * TODO(HR): ภาพแบบฟอร์มที่ได้มาถูกตัดด้านขวาหลายบรรทัด ข้อความในวงเล็บ [ ] ของ comment แต่ละข้อเรียบเรียงต่อให้ครบประโยค
 *   ต้องเทียบกับสัญญาฉบับจริงที่พิมพ์จาก Access ยืนยันแล้วให้ลบ <DraftNotice> ด้านล่าง
 * TODO(Tech Lead): ชื่อผู้มีอำนาจลงนามของบริษัท (กรรมการผู้จัดการ) ยังไม่มีช่องในตาราง company
 *   ตอนนี้เว้นเส้นให้เขียนมือ ห้ามใส่ชื่อจริงในโค้ด ถ้าต้องการพิมพ์ชื่อให้เพิ่มช่องในตาราง company
 * - ค่าจ้างเป็นตัวอักษรใช้ bahtText แทน BahtText ของ Access (ในฟอร์ม Access เดิมขึ้น #Error)
 */

export type EmploymentContractDocData = {
  /** วันที่ทำสัญญา (ยังไม่บันทึกสัญญา = null แสดงเส้นว่าง) */
  contractDate: Date | null
  company: { name: string; address: string | null }
  employee: {
    fullName: string
    nationalId: string | null
    birthDate: string | null
    address: string
  }
  position: string | null
  workplace: string | null
  /** อัตราค่าจ้าง (บาท) จากผลสัมภาษณ์ */
  wageRate: string | null
  /** ประเภทค่าจ้าง (รายวัน / รายเดือน) จากผลสัมภาษณ์ */
  wageType: string | null
  /** เงินได้อื่น ๆ จากผลสัมภาษณ์ */
  allowances: AllowanceText[]
  probationDays: number | null
  probationStartDate: Date | null
}

export function EmploymentContractDocument({
  data,
  size,
  isPrint = false,
}: {
  data: EmploymentContractDocData
  size?: "fit" | "actual"
  /** หน้าพิมพ์: ไม่แสดงแถบเตือน "ร่าง" */
  isPrint?: boolean
}) {
  const contractDateInput = data.contractDate ? data.contractDate.toISOString().slice(0, 10) : ""
  const age = ageText(data.employee.birthDate, contractDateInput)
  const wage = data.wageRate ? Number(data.wageRate).toLocaleString("th-TH", { maximumFractionDigits: 2 }) : ""
  const q = (text: string) => <strong>“{text}”</strong>

  return (
    <>
      {!isPrint && (
        <DraftNotice>
          แบบฟอร์มที่ได้มาถูกตัดด้านขวาบางบรรทัด ข้อความส่วนที่ขาดเรียบเรียงต่อให้ครบประโยค ต้องเทียบกับสัญญาจ้างฉบับจริงจาก Access ก่อนให้ลงนาม
        </DraftNotice>
      )}
      <A4Sheet size={size}>
        {/* ตัวอักษรและระยะบรรทัดเล็กกว่าเอกสารอื่น ให้จบใน 1 หน้า A4 เหมือนแบบฟอร์ม Access */}
        <div className="text-[0.82em] leading-[1.5]">
        <p className="text-right text-[0.9em] font-bold">ลับเฉพาะ</p>
        <DocTitle>สัญญาจ้างงาน</DocTitle>

        <p className="indent-[3em]">
          สัญญาฉบับนี้ทำขึ้นเมื่อวันที่
          <Blank value={formatThaiDateFull(data.contractDate)} width={12} />
          ระหว่าง
          <Blank value={data.company.name} width={16} />
          สำนักงานตั้งอยู่
          <Blank value={data.company.address} width={24} />
          โดย
          <Blank width={14} />
          ตำแหน่งกรรมการผู้จัดการ ในฐานะนายจ้าง ซึ่งต่อไปในสัญญานี้เรียกว่า {q("บริษัท")} ฝ่ายหนึ่ง กับ
          <Blank value={data.employee.fullName} width={15} />
          อายุ
          <Blank value={age} width={3} />
          ปี บัตรประจำตัวประชาชนเลขที่
          <Blank value={data.employee.nationalId ? formatNationalId(data.employee.nationalId) : ""} width={11} />
          ที่อยู่
          <Blank value={data.employee.address} width={24} />
          ซึ่งต่อไปในสัญญานี้เรียกว่า {q("พนักงาน")} อีกฝ่ายหนึ่ง โดยทั้ง 2 ฝ่ายได้ตกลงกันดังต่อไปนี้
        </p>

        <ol className="mt-[0.6em] space-y-[0.35em] [&>li]:indent-[3em]">
          {/* [ในตำแหน่ง ... ประจำหน่วยงาน ... ตามที่ "บริษัท"] */}
          <li>
            1. {q("บริษัท")} ตกลงจ้าง {q("พนักงาน")} และ {q("พนักงาน")} ตกลงรับจ้างทำงานให้กับ {q("บริษัท")} ในตำแหน่ง
            <Blank value={data.position} width={10} />
            ประจำหน่วยงาน
            <Blank value={data.workplace} width={14} />
            ตามที่ {q("บริษัท")} กำหนด และงานอื่นๆ ที่ {q("บริษัท")} จะได้มอบหมาย
          </li>
          {/* [ตามที่กฎหมายกำหนด และ "พนักงาน" ตกลงปฏิบัติตามที่ "บริษัท"] กำหนดไว้ในข้อบังคับ */}
          <li>
            2. {q("บริษัท")} ตกลงจ่ายค่าจ้างให้ {q("พนักงาน")} ในอัตรา
            <Blank value={wage} width={7} />
            บาท{wageUnitText(data.wageType)} (
            <Blank value={bahtText(data.wageRate)} width={14} />)
            {data.allowances.length > 0 && ` และเงินได้อื่น ได้แก่ ${allowancesText(data.allowances)}`}{" "}
            {q("พนักงาน")} จะต้องเป็นผู้เสียภาษีเงินได้
            และเงินสมทบเข้ากองทุนประกันสังคม (ส่วนของลูกจ้าง) โดยให้ {q("บริษัท")} หัก ณ ที่จ่าย
            นำส่งกรมสรรพากรและสำนักงานประกันสังคมตามที่กฎหมายกำหนด และ {q("พนักงาน")} ตกลงปฏิบัติตามที่ {q("บริษัท")}
            กำหนดไว้ในข้อบังคับ
          </li>
          {/* [หรือในกรณีที่] "พนักงาน" มีผลงาน... / [สม] / [สุด] */}
          <li>
            3. ให้ {q("พนักงาน")} ทดลองงาน
            <Blank value={data.probationDays ? String(data.probationDays) : ""} width={3} />
            วัน นับตั้งแต่วันที่
            <Blank value={formatThaiDateFull(data.probationStartDate)} width={12} />
            ในระหว่างทดลองงาน {q("บริษัท")} สงวนสิทธิในการเลิกจ้าง {q("พนักงาน")} โดยไม่จ่ายค่าชดเชยใดๆ
            และไม่ต้องบอกกล่าวล่วงหน้า ในกรณีที่ {q("พนักงาน")} มีผลงานหรือพฤติกรรมไม่เป็นที่น่าพอใจ {q("พนักงาน")}
            ไม่มีความสามารถเหมาะสม ทำความผิดมีชื่อในทะเบียนประวัติอาชญากรรมและได้รับโทษจำคุกตามคำพิพากษาถึงที่สุด
            หรือมีสุขภาพหรือทัศนคติที่ไม่เหมาะสม
          </li>
          {/* [เป็นพนักงานของ "บริษัท"] */}
          <li>
            4. หาก {q("พนักงาน")} ผ่านการทดลองงาน {q("พนักงาน")} จะได้รับการบรรจุเป็นพนักงานของ {q("บริษัท")}
          </li>
          {/* [เปลี่ยนแปลงลักษณะ]งาน / [ตามความเหมาะสม] */}
          <li>
            5. {q("บริษัท")} มีสิทธิเปลี่ยนแปลงเวลาทำงาน และ/หรือโยกย้าย และ/หรือเปลี่ยนแปลงลักษณะงาน
            ไปทำแห่งอื่น หรือแผนกอื่นภายใน {q("บริษัท")} หรือระหว่าง {q("บริษัท")} ในเครือ ตามความเหมาะสม
          </li>
          {/* [ได้รับ]... [สร้างสรรค์] / [ครอง] ... ส่วนท้ายของข้อนี้ถูกตัดในภาพมากที่สุด */}
          <li>
            6. {q("พนักงาน")} ยินยอมโอนลิขสิทธิ์ที่ {q("พนักงาน")} เป็นเจ้าของอยู่ หรือที่จะได้รับจากการสร้างสรรค์ผลงานในระหว่างการเป็น{" "}
            {q("พนักงาน")} ของ {q("บริษัท")} ให้แก่ {q("บริษัท")} ตลอดอายุแห่งการคุ้มครองลิขสิทธิ์ โดยถือว่าได้รวมอยู่ในอัตราค่าจ้างแล้ว
          </li>
          {/* [คำสั่งของ "บริษัท" ที่มีอยู่ใน]ปัจจุบัน */}
          <li>
            7. {q("พนักงาน")} ตกลงปฏิบัติตามข้อบังคับเกี่ยวกับการทำงาน ประกาศ ระเบียบ และคำสั่งของ {q("บริษัท")}{" "}
            ที่มีอยู่ในปัจจุบัน และที่ {q("บริษัท")} จะกำหนดขึ้นในภายหน้า
          </li>
          {/* [มาจาก "บริษัท"] / [ก่อให้เกิดความเสียหาย] / [อม...] */}
          <li>
            8. {q("พนักงาน")} รับทราบว่า เอกสาร ข้อมูล หรือสิ่งใดๆ ที่กระทำและที่ได้รับมาจาก {q("บริษัท")}{" "}
            เป็นข้อมูลอันเป็นความลับ {q("พนักงาน")} ไม่มีสิทธินำไปเปิดเผย หรือกระทำการใดๆ อันอาจก่อให้เกิดความเสียหายแก่{" "}
            {q("บริษัท")} เว้นแต่เป็นการเปิดเผยตามคำสั่งศาล หรือตามข้อกำหนดของกฎหมาย หรือได้รับความยินยอมเป็นหนังสือจาก{" "}
            {q("บริษัท")}
          </li>
          {/* [แจ้งให้อีกฝ่ายหนึ่งทราบเป็นหนังสือล่วงหน้าไม่น้อยกว่า] 30 วัน */}
          <li>
            9. ถ้าคู่สัญญาฝ่ายหนึ่งฝ่ายใดประสงค์จะเลิกสัญญาจ้างนี้ คู่สัญญาต้องแจ้งให้อีกฝ่ายหนึ่งทราบเป็นหนังสือล่วงหน้าไม่น้อยกว่า
            30 วัน
          </li>
          {/* [เอกสาร] / [ใต้การครอบครอง]ของ */}
          <li>
            10. เมื่อสัญญานี้สิ้นสุดลงไม่ว่าด้วยเหตุใดก็ตาม {q("พนักงาน")} จะต้องส่งคืนซึ่งเอกสาร รายงาน วัสดุ สิ่งของ
            ทรัพย์สินอื่นๆ อันเกี่ยวกับการดำเนินกิจการของ {q("บริษัท")} และที่อยู่ภายใต้การครอบครองของ {q("พนักงาน")} ให้แก่{" "}
            {q("บริษัท")} โดยพลัน
          </li>
        </ol>

        <p className="mt-[0.6em] indent-[3em]">
          สัญญาจ้างงานฉบับนี้ทำเป็นสองฉบับ มีข้อความถูกต้องตรงกัน ซึ่งทั้ง 2 ฝ่ายได้อ่านและเข้าใจข้อความดีแล้ว
          จึงได้ลงลายมือชื่อไว้เป็นสำคัญต่อหน้าพยาน และต่างเก็บไว้ฝ่ายละฉบับ
        </p>

        <div className="mt-[1.6em] grid grid-cols-2 gap-x-[2em] gap-y-[1.6em]">
          <Signature role="บริษัท" />
          <Signature role="พนักงาน" name={data.employee.fullName} />
          <Signature role="พยาน" />
          <Signature role="พยาน" />
        </div>

        <p className="mt-[1.5em] border-t border-current pt-[0.4em] text-center text-[0.8em]">
          หมายเหตุ เป็นเอกสารลับเฉพาะ ห้ามมิให้ผู้ใดนำไปเปิดเผยแก่บุคคลอื่นเป็นอันขาด ถือเป็นความผิดทางวินัย
        </p>
        </div>
      </A4Sheet>
    </>
  )
}
