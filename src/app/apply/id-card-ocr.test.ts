import { describe, expect, it } from "vitest"
import { closestOption, findThaiDates, parseThaiIdCard } from "./id-card-ocr"

// ข้อมูลปลอมทั้งหมด (เลขบัตรขึ้นต้น 99999 ผ่านหลักตรวจสอบแต่ไม่ใช่ของใคร)
const TODAY = "2026-12-02"

const CLEAN_CARD = `
บัตรประจำตัวประชาชน Thai National ID Card
เลขประจำตัวประชาชน 9 9999 00001 23 6
Identification Number
ชื่อตัวและชื่อสกุล นาย ทดสอบ ระบบงาน
Name Mr. Todsob
Last name Rabobngan
เกิดวันที่ 12 ม.ค. 2530
Date of Birth 12 Jan. 1987
ศาสนา พุทธ
ที่อยู่ 99/1 หมู่ที่ 3 ซ.ตัวอย่าง ถ.ทดลอง ต.บางรักพัฒนา
อ.บางบัวทอง จ.นนทบุรี
1 ก.พ. 2565 11 ม.ค. 2574
วันออกบัตร วันบัตรหมดอายุ
`

describe("อ่านข้อความจากรูปบัตรประชาชน (parseThaiIdCard)", () => {
  it("บัตรที่อ่านได้ชัด: ได้ทุกช่อง", () => {
    expect(parseThaiIdCard(CLEAN_CARD, TODAY)).toEqual({
      nationalId: "9999900001236",
      titleTh: "นาย",
      firstNameTh: "ทดสอบ",
      lastNameTh: "ระบบงาน",
      firstNameEn: "Todsob",
      lastNameEn: "Rabobngan",
      birthDate: "1987-01-12",
      idCardIssuedAt: "2022-02-01",
      idCardExpiresAt: "2031-01-11",
      religion: "พุทธ",
      addressNo: "99/1",
      moo: "3",
      road: "ซ.ตัวอย่าง ถ.ทดลอง",
      subdistrict: "บางรักพัฒนา",
      district: "บางบัวทอง",
      province: "นนทบุรี",
    })
  })

  it("ข้อความจริงจาก OCR ของรูปบัตรปลอม (ป้ายเพี้ยน: เกิด→เคิด, ก.พ.→กุพ., บรรทัดอังกฤษเป็นขยะ)", () => {
    const ocrText = `บัตรประจําตัวประชาชน โกทล[| ลยป์อทล|! !0 คืลแล่
เลขประจําตัวประชาชน 9 9999 00001 23 6
ซื้อตัวและชือสกุล นาย ทดสอบ ระบบงาน
[งลทาอ ทห 1อสรอ๐10
! ลร1 ทลทาล ผลอ๐9อทยฮุลท
เคิดวันที่ 12 ม.ค. 2530
ปิลไอ ๐1 3เหฝ่า 12 ]ลท. 1987
ศาสนา พุทธ
ที่อยู่ 99/1 หมู่ที่ 3 ต.บางรักพัฒนา
อ.บางบัวทอง จ.นนทบุรี
1 กุพ. 2565                                        11 ม.ค. 2574
วันออกบัตร                                           วันบัตรหมดอายุ`
    expect(parseThaiIdCard(ocrText, TODAY)).toEqual({
      nationalId: "9999900001236",
      titleTh: "นาย",
      firstNameTh: "ทดสอบ",
      lastNameTh: "ระบบงาน",
      birthDate: "1987-01-12",
      idCardIssuedAt: "2022-02-01",
      idCardExpiresAt: "2031-01-11",
      religion: "พุทธ",
      addressNo: "99/1",
      moo: "3",
      subdistrict: "บางรักพัฒนา",
      district: "บางบัวทอง",
      province: "นนทบุรี",
    })
  })

  it("ข้อความจริงจาก OCR ไทย+อังกฤษ (Tesseract ใน PR #41): ได้ชื่ออังกฤษ, ก.พ. อ่านเป็น aw. จึงไม่เดาวันออกบัตร", () => {
    const ocrText = `บัตรประจําตัวประชาชน Thai National ID Card\r
เลขประจําตัวประชาชน      9 9999 00001 23 6\r
ชื่อตัวและชื่อสกุล      นาย ทดสอบ ระบบงาน\r
Name Mr. Todsob\r
Last name Rabobngan\r
เคิดวันที่ 12 ม.ค. 2530\r
Date of Birth 12 Jan. 1987\r
ศาสนา พุทธ\r
ที่อยู่ 99/1 หมู่ที่ 3 ต.บางรักพัฒนา\r
อ.บางบัวทอง จ.นนทบุรี\r
1 aw. 2565                                        11 ม.ค. 2574\r
วันออกบัตร                                      วันบัตรหมดอายุ\r
`
    expect(parseThaiIdCard(ocrText, TODAY)).toEqual({
      nationalId: "9999900001236",
      titleTh: "นาย",
      firstNameTh: "ทดสอบ",
      lastNameTh: "ระบบงาน",
      firstNameEn: "Todsob",
      lastNameEn: "Rabobngan",
      birthDate: "1987-01-12",
      religion: "พุทธ",
      addressNo: "99/1",
      moo: "3",
      subdistrict: "บางรักพัฒนา",
      district: "บางบัวทอง",
      province: "นนทบุรี",
    })
  })

  it("ข้อความจริงจาก OCR ของรูปบัตรปลอมที่เบลอ มีแสงสะท้อน (ป้ายที่อยู่อ่านเป็น Hoy, ชื่อเดือนไทยพัง)", () => {
    const ocrText = `บัตรประจําตัวประชาชน Thai National ID Card

9 9999 00001 23 6
นาย ทดสอบ ระบบงาน
Name 96 โอสร๐๒

Last name Rabobngan

เกิดวันที่ 12 yun 2530

Date of Birth 12 Jan. 1987
ศาสนา พุทธ

Sodan donna

Hoy 99/1 หมู่ที 3 ต.บางรักพัฒนา
อ.บางบัวหอง จ.นนทบุรี

โกพ. 2565                            Tum 2574
Yeon 0                                          จินปัดระนเดวาม

1 Feb. 2022                                    11 Jan 2031
Date of พรบ๓

Date of Expery
`
    expect(parseThaiIdCard(ocrText, TODAY)).toEqual({
      nationalId: "9999900001236",
      titleTh: "นาย",
      firstNameTh: "ทดสอบ",
      lastNameTh: "ระบบงาน",
      lastNameEn: "Rabobngan",
      birthDate: "1987-01-12",
      idCardIssuedAt: "2022-02-01",
      idCardExpiresAt: "2031-01-11",
      religion: "พุทธ",
      addressNo: "99/1",
      moo: "3",
      subdistrict: "บางรักพัฒนา",
      // อ่านเพี้ยน (บางบัวทอง) ยังแก้ไม่ได้จนกว่าจะมีรายชื่ออำเภอทั้งประเทศ ผู้สมัครต้องตรวจเอง
      district: "บางบัวหอง",
      province: "นนทบุรี",
    })
  })

  it("บ้านเลขที่: ไม่เอาเลขหมู่มาเป็นบ้านเลขที่", () => {
    expect(parseThaiIdCard("ที่อยู่ หมู่ 3 ต.บางรักพัฒนา", TODAY).addressNo).toBeUndefined()
    expect(parseThaiIdCard("ที่อยู่ 12/5 หมู่ 3 ต.บางรักพัฒนา", TODAY)).toMatchObject({ addressNo: "12/5", moo: "3" })
  })

  it("บัตรจริงมีวันที่อังกฤษใต้วันที่ไทย: ชื่อเดือนไทยเพี้ยนก็ยังได้วันออกบัตรจากบรรทัดอังกฤษ", () => {
    const text = "เคิดวันที่ 12 ม.ค. 2530\nDate of Birth 12 Jan. 1987\n1 aw. 2565 11 ม.ค. 2574\n1 Feb. 2022 11 Jan. 2031"
    expect(parseThaiIdCard(text, TODAY)).toEqual({
      birthDate: "1987-01-12",
      idCardIssuedAt: "2022-02-01",
      idCardExpiresAt: "2031-01-11",
    })
  })

  it("ชื่ออังกฤษ: คำนำหน้าอ่านเพี้ยน (Mr. → 1) ยังได้ชื่อ, ไม่เอานามสกุลมาเป็นชื่อ, คำขยะไม่นับ", () => {
    expect(parseThaiIdCard("Name 1 Todsob\nLast name Rabobngan", TODAY)).toEqual({ firstNameEn: "Todsob", lastNameEn: "Rabobngan" })
    expect(parseThaiIdCard("Last name Rabobngan", TODAY)).toEqual({ lastNameEn: "Rabobngan" })
    expect(parseThaiIdCard("Name 96 โอสร๐๒", TODAY)).toEqual({})
    // ชื่ออ่านไม่ออก ต้องไม่ได้ชื่อ "Mr" (เจอจริงตอนวัดผลกับรูปบัตรปลอม)
    expect(parseThaiIdCard("Name Mr. โอสร๐๒", TODAY).firstNameEn).toBeUndefined()
    expect(parseThaiIdCard("Name Mr.Todsob", TODAY)).toEqual({ firstNameEn: "Todsob", titleTh: "นาย" })
    expect(parseThaiIdCard("Name Mrs Todsob", TODAY)).toEqual({ firstNameEn: "Todsob", titleTh: "นาง" })
  })

  it("คำนำหน้าไทยกำกวม (นาข) ใช้ Mr./Mrs./Miss จากบรรทัดอังกฤษแทน", () => {
    const text = "9 9999 00001 23 6\nชื่อตัวและชื่อสกุล นาข ทดสอบ ระบบงาน\nName Miss Todsob\nLast name Rabobngan"
    expect(parseThaiIdCard(text, TODAY)).toMatchObject({ titleTh: "นางสาว", firstNameTh: "ทดสอบ", firstNameEn: "Todsob" })
  })

  it("ไม่มีป้ายวันเกิด: ใช้วันที่เก่าสุด, วันที่ 2 วันห่างไม่เกิน 10 ปี = วันออก/หมดอายุ", () => {
    expect(parseThaiIdCard("12 ม.ค. 2530\n1 ก.พ. 2565 11 ม.ค. 2574", TODAY)).toEqual({
      birthDate: "1987-01-12",
      idCardIssuedAt: "2022-02-01",
      idCardExpiresAt: "2031-01-11",
    })
    expect(parseThaiIdCard("1 ก.พ. 2565 11 ม.ค. 2574", TODAY)).toEqual({
      idCardIssuedAt: "2022-02-01",
      idCardExpiresAt: "2031-01-11",
    })
  })

  it("เลขบัตรผิดหลักตรวจสอบ = ไม่กรอก (ดีกว่ากรอกผิด)", () => {
    const result = parseThaiIdCard(CLEAN_CARD.replace("9 9999 00001 23 6", "9 9999 00001 23 7"), TODAY)
    expect(result.nationalId).toBeUndefined()
  })

  it("เลขไทย, น.ส., จังหวัดที่ OCR อ่านเพี้ยน 1 ตัว", () => {
    const text = `
      ๙ ๙๙๙๙ ๐๐๐๐๑ ๒๓ ๖
      ชื่อตัวและชื่อสกุล น.ส. ตัวอย่าง ทดลองใช้
      ที่อยู่ 12 ต.ในเมือง อ.เมืองขอนแก่น จ.ขอนแกน
    `
    expect(parseThaiIdCard(text, TODAY)).toMatchObject({
      nationalId: "9999900001236",
      titleTh: "นางสาว",
      firstNameTh: "ตัวอย่าง",
      lastNameTh: "ทดลองใช้",
      addressNo: "12",
      subdistrict: "ในเมือง",
      district: "เมืองขอนแก่น",
      province: "ขอนแก่น",
    })
  })

  it("ข้อความจริงจาก OCR: ทิอยู่ (ป้ายเพี้ยน) + ที่อยู่กรุงเทพฯ, ตำบลที่สระ ำ ถูกแยกเป็น 2 ตัว", () => {
    const ocrText = `เลขประจําตัวประชาชน 9 9999 00001 23 6
ชื่อตัวและชื่อสกุล นางสาว ตัวอย่าง ทดลองใช้
เคิดวันที่ 5 มิ.ย. 2540
ทิอยู่ 12 แขวงลาดยาว เขตจตุจักร กรุงเทพมหานคร`
    expect(parseThaiIdCard(ocrText, TODAY)).toEqual({
      nationalId: "9999900001236",
      titleTh: "นางสาว",
      firstNameTh: "ตัวอย่าง",
      lastNameTh: "ทดลองใช้",
      birthDate: "1997-06-05",
      addressNo: "12",
      subdistrict: "ลาดยาว",
      district: "จตุจักร",
      province: "กรุงเทพมหานคร",
    })
    expect(parseThaiIdCard("ทีอยู่ 99/1 หมู่ที 3 ต.บางรักพัฒนา", TODAY).moo).toBe("3")
    expect(parseThaiIdCard("ที่อยู่ 99/1 หมูที่ 12 ต.บางรักพัฒนา", TODAY).moo).toBe("12")
    expect(parseThaiIdCard("5 หมู่ 2 ตําบลบ้านใหม่ อําเภอปากเกร็ด", TODAY)).toMatchObject({
      subdistrict: "บ้านใหม่",
      district: "ปากเกร็ด",
    })
  })

  it("บรรทัดชื่อแบบต่างๆ ที่ OCR อ่านได้", () => {
    const id = "9 9999 00001 23 6\n"
    const name = (line: string) => {
      const r = parseThaiIdCard(id + line, TODAY)
      return [r.titleTh, r.firstNameTh, r.lastNameTh]
    }
    // ป้ายติดคำนำหน้า
    expect(name("ชื่อตัวและชื่อสกุลนาย ทดสอบ ระบบงาน")).toEqual(["นาย", "ทดสอบ", "ระบบงาน"])
    // ป้ายเพี้ยนจนไม่มีคำว่า ชื่อ แต่อยู่ใต้เลขบัตร
    expect(name("ซื้อตัวและชือสกุล นางสาว ตัวอย่าง ทดลองใช้")).toEqual(["นางสาว", "ตัวอย่าง", "ทดลองใช้"])
    expect(name("ขอตัวและขอสกล นาง ตัวอย่าง ทดลองใช้")).toEqual(["นาง", "ตัวอย่าง", "ทดลองใช้"])
    // คำนำหน้าอ่านเพี้ยน 1 ตัว: ใกล้แบบเดียว = ได้คำนำหน้า, ใกล้ทั้ง นาย/นาง = กรอกแค่ชื่อ-นามสกุล
    expect(name("ชื่อตัวและชื่อสกุล นางสาร ตัวอย่าง ทดลองใช้")).toEqual(["นางสาว", "ตัวอย่าง", "ทดลองใช้"])
    expect(name("ชื่อตัวและชื่อสกุล นาข ทดสอบ ระบบงาน")).toEqual([undefined, "ทดสอบ", "ระบบงาน"])
    // คำนำหน้าติดกับชื่อ
    expect(name("ชื่อตัวและชื่อสกุล นายทดสอบ ระบบงาน")).toEqual(["นาย", "ทดสอบ", "ระบบงาน"])
    // ไม่มีคำนำหน้าที่เดาได้ = ไม่กรอก
    expect(name("ชื่อตัวและชื่อสกุล ขขข ทดสอบ ระบบงาน")).toEqual([undefined, undefined, undefined])
  })

  it("กรุงเทพฯ (แขวง/เขต ไม่มี จ.)", () => {
    const result = parseThaiIdCard("ที่อยู่ 5 แขวงลาดยาว เขตจตุจักร กรุงเทพมหานคร", TODAY)
    expect(result).toMatchObject({ subdistrict: "ลาดยาว", district: "จตุจักร", province: "กรุงเทพมหานคร" })
  })

  it("ข้อความมั่ว/ว่าง = ไม่มีช่องไหนเลย", () => {
    expect(parseThaiIdCard("", TODAY)).toEqual({})
    expect(parseThaiIdCard("asdf 1234 ทดสอบ", TODAY)).toEqual({})
  })

  it("ไม่เอา 'นาง' ที่อยู่กลางชื่อตำบลมาเป็นคำนำหน้า", () => {
    const result = parseThaiIdCard("ที่อยู่ 7 ต.บางนางเกรง อ.เมือง", TODAY)
    expect(result.titleTh).toBeUndefined()
    expect(result.firstNameTh).toBeUndefined()
  })

  it("วันเกิดในอนาคตไม่เอา", () => {
    expect(parseThaiIdCard("เกิดวันที่ 1 ม.ค. 2580", TODAY).birthDate).toBeUndefined()
  })
})

describe("ตัวช่วย", () => {
  it("findThaiDates: ตัวย่อมีจุด/ไม่มีจุด/ชื่อเต็ม และวันที่ไม่มีจริง", () => {
    expect(findThaiDates("12 ม.ค. 2530")).toEqual(["1987-01-12"])
    expect(findThaiDates("3 มีค 2541")).toEqual(["1998-03-03"])
    expect(findThaiDates("29 กุมภาพันธ์ 2567")).toEqual(["2024-02-29"])
    expect(findThaiDates("30 ก.พ. 2567")).toEqual([])
    // ตัวย่ออ่านเพี้ยน 1 ตัว: ใกล้เดือนเดียว = เดาได้, ใกล้หลายเดือน = ไม่เดา
    expect(findThaiDates("1 กุพ. 2565")).toEqual(["2022-02-01"])
    expect(findThaiDates("1 กข 2565")).toEqual([])
  })
  it("closestOption: ใกล้พอ = ได้ตัวเลือก, ห่างไป = ไม่ได้", () => {
    expect(closestOption("นนทบุร", ["นนทบุรี", "ปทุมธานี"])).toBe("นนทบุรี")
    expect(closestOption("ขขขข", ["นนทบุรี", "ปทุมธานี"])).toBeUndefined()
  })
})
