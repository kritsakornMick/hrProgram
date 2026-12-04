import { describe, expect, it } from "vitest"
import { normalizeThaiOcrText, parseApplicantOcrDocuments, parseApplicantOcrTexts } from "./ocr-parser"

describe("parseApplicantOcrTexts", () => {
  it("extracts labelled Thai identity-card fields and converts Buddhist dates", () => {
    const fields = parseApplicantOcrTexts(
      [
        "ชื่อตัวและชื่อสกุล นายทดสอบ ระบบ",
        "เกิดวันที่ ๑ มกราคม ๒๕๓๐",
        "วันออกบัตร 2 กุมภาพันธ์ 2565",
        "วันบัตรหมดอายุ 3 มีนาคม 2570",
      ].join("\n"),
      "",
    )

    expect(fields).toMatchObject({
      titleTh: "นาย",
      firstNameTh: "ทดสอบ",
      lastNameTh: "ระบบ",
      birthDate: "1987-01-01",
      idCardIssuedAt: "2022-02-02",
      idCardExpiresAt: "2027-03-03",
    })
  })

  it("extracts labelled resume contact and education fields without guessing unlabeled data", () => {
    const fields = parseApplicantOcrTexts(
      "",
      [
        "ชื่อ-นามสกุล: นายตัวอย่าง บุคคล",
        "มือถือ: O80-000-0000",
        "ที่อยู่ตามทะเบียนบ้าน: บ้านเลขที่ 12 หมู่ 3 ตำบลตัวอย่าง อำเภอเมือง จังหวัดกรุงเทพมหานคร",
        "ระดับการศึกษา: ปริญญาตรี",
        "สาขาวิชา: บริหารธุรกิจ",
        "ปีที่สำเร็จการศึกษา: 2020",
        "น้ำหนัก: 72.5",
        "ส่วนสูง: 170",
      ].join("\n"),
    )

    expect(fields).toMatchObject({
      mobilePhone: "0800000000",
      currentAddress: "บ้านเลขที่ 12 หมู่ 3 ตำบลตัวอย่าง อำเภอเมือง จังหวัดกรุงเทพมหานคร",
      educationLevel: "ปริญญาตรี",
      major: "บริหารธุรกิจ",
      graduationYear: "2563",
      weightKg: "72.5",
      heightCm: "170",
    })
    // ชื่อไทยต้องมาจากบัตรประชาชนเท่านั้น ไม่ดึงจากเอกสารอื่น
    expect(fields.titleTh).toBeUndefined()
    expect(fields.firstNameTh).toBeUndefined()
    expect(fields.lastNameTh).toBeUndefined()
    expect(fields.lastEmployer).toBeUndefined()
  })

  it("matches common English resume labels and translates known form values", () => {
    const fields = parseApplicantOcrTexts(
      "",
      [
        "Full Name: Mr John Smith",
        "DOB: October 15, 1991",
        "Mobile Number: +66 63 496 9561",
        "Address: Thung Song District, Nakhon Si Thammarat Province",
        "Nationality: Thai",
        "Religion: Buddhist",
        "Marital Status: Single",
        "Education Level: Bachelor's Degree",
        "University: Example University",
        "Major: Computer Science",
        "Job Title: Cybersecurity Analyst",
        "Reason for Leaving: Seeking Career Advancement",
        "Languages: English, Thai",
        "Year of Graduation: 2025",
        "Number of Siblings: 3",
      ].join("\n"),
    )

    expect(fields).toMatchObject({
      mobilePhone: "0634969561",
      currentAddress: "อำเภอ Thung Song, จังหวัดนครศรีธรรมราช",
      district: "Thung Song",
      province: "นครศรีธรรมราช",
      nationality: "ไทย",
      religion: "พุทธ",
      maritalStatus: "โสด",
      educationLevel: "ปริญญาตรี",
      lastInstitution: "Example University",
      major: "วิทยาการคอมพิวเตอร์",
      lastPosition: "นักวิเคราะห์ความมั่นคงปลอดภัยไซเบอร์",
      leavingReason: "ต้องการความก้าวหน้า",
      languageSkills: "อังกฤษ",
      graduationYear: "2568",
      siblingsCount: "3",
    })
    // ชื่อและวันเกิดต้องมาจากบัตรประชาชนเท่านั้น ไม่ดึงจากเอกสารอื่น
    expect(fields.titleTh).toBeUndefined()
    expect(fields.firstNameEn).toBeUndefined()
    expect(fields.lastNameEn).toBeUndefined()
    expect(fields.birthDate).toBeUndefined()
    expect(fields.firstNameTh).toBeUndefined()
    expect(fields.lastNameTh).toBeUndefined()
  })

  it("extracts common English resume header and inline education details", () => {
    const resumeText = [
      "SAMPLE APPLICANT",
      "Address: Thung Song District, Nakhon Si Thammarat Province",
      "Phone: 080-123-4567",
      "Email: sample@example.com",
      "OBJECTIVE",
      "EDUCATION",
      "Example University of Technology, Nakhon Si Thammarat Campus (Sample Campus)",
      "Bachelor of Science in Information Technology | Expected Graduation: 2027 | Current GPA: 3.86",
    ].join("\n")
    const fields = parseApplicantOcrTexts("Name: Mr. Misread\nLast name: Misread", resumeText)

    expect(fields).toMatchObject({
      mobilePhone: "0801234567",
      currentAddress: "อำเภอ Thung Song, จังหวัดนครศรีธรรมราช",
      district: "Thung Song",
      province: "นครศรีธรรมราช",
      lastInstitution: "Example University of Technology, Nakhon Si Thammarat Campus (Sample Campus)",
      institutionProvince: "นครศรีธรรมราช",
      educationLevel: "ปริญญาตรี",
      major: "เทคโนโลยีสารสนเทศ",
      graduationYear: "2570",
      gpa: "3.86",
    })
    // ชื่ออังกฤษมาจากบัตรประชาชนเท่านั้น ชื่อบนหัวเรซูเม่ไม่ถูกนำมาใช้
    expect(fields.firstNameEn).toBe("Misread")
    expect(fields.lastNameEn).toBe("Misread")

    // ไม่มีบัตรประชาชน → ไม่เดาชื่อจากหัวเอกสารเลย
    const withoutIdCard = parseApplicantOcrTexts("", resumeText)
    expect(withoutIdCard.firstNameEn).toBeUndefined()
    expect(withoutIdCard.lastNameEn).toBeUndefined()
  })

  it("preserves unrecognized English values instead of guessing translations", () => {
    const fields = parseApplicantOcrTexts(
      "",
      [
        "Major: Aerospace Engineering",
        "Job Title: Chief Operating Officer",
        "Reason for Leaving: Personal reasons",
      ].join("\n"),
    )

    expect(fields).toMatchObject({
      major: "Aerospace Engineering",
      lastPosition: "Chief Operating Officer",
      leavingReason: "Personal reasons",
    })
  })

  it("does not mistake the next field label for a missing name value", () => {
    const fields = parseApplicantOcrTexts("ชื่อตัวและชื่อสกุล\nDate of birth\n1 January 1990", "")

    expect(fields.firstNameTh).toBeUndefined()
    expect(fields.lastNameTh).toBeUndefined()
    expect(fields.birthDate).toBe("1990-01-01")
  })

  it("ignores invalid national IDs and invalid dates", () => {
    const fields = parseApplicantOcrTexts(
      ["เลขประจำตัวประชาชน 0 1234 56789 01 2", "เกิดวันที่ 31 กุมภาพันธ์ 2530"].join("\n"),
      "",
    )

    expect(fields.nationalId).toBeUndefined()
    expect(fields.birthDate).toBeUndefined()
  })

  it("extracts vehicle license and military details from attached documents", () => {
    const fields = parseApplicantOcrTexts(
      "",
      [
        "ชนิดใบขับขี่รถยนต์: รถยนต์ส่วนบุคคล (5 ปี)",
        "วันที่ออกใบอนุญาต: 1 กุมภาพันธ์ 2565",
        "วันหมดอายุใบอนุญาต: 1 กุมภาพันธ์ 2570",
        "สถานภาพทางทหาร: เรียน รด. ครบ 3 ปี",
      ].join("\n"),
    )

    expect(fields).toMatchObject({
      carLicenseType: "รถยนต์ส่วนบุคคล (5 ปี)",
      licenseIssuedAt: "2022-02-01",
      licenseExpiresAt: "2027-02-01",
      militaryStatus: "เรียน รด. ครบ 3 ปี",
    })
  })

  it("maps commercial vehicle license classes to the matching form option", () => {
    const fields = parseApplicantOcrTexts("", "ประเภทใบขับขี่: ใบอนุญาตขับรถทุกประเภท บ.2")

    expect(fields.carLicenseType).toBe("ท.2")
  })

  it("combines fields from multiple attachment types and marks uploaded licenses", () => {
    const fields = parseApplicantOcrDocuments([
      {
        label: "บัตรประชาชน",
        isIdCard: true,
        kind: "ID_CARD",
        text: "เกิดวันที่ 1 มกราคม 2530",
      },
      {
        label: "ทะเบียนบ้าน",
        kind: "HOUSE_REGISTRATION",
        text: "ที่อยู่ตามทะเบียนบ้าน: บ้านเลขที่ 12 หมู่ 3 ตำบลตัวอย่าง อำเภอเมือง จังหวัดกรุงเทพมหานคร",
      },
      {
        label: "วุฒิการศึกษา",
        kind: "EDUCATION_CERT",
        text: "ระดับการศึกษา: ปริญญาตรี\nสถานศึกษา: มหาวิทยาลัยตัวอย่าง",
      },
      {
        label: "ใบขับขี่รถยนต์",
        kind: "CAR_LICENSE",
        text: "ชนิดใบขับขี่รถยนต์: รถยนต์ส่วนบุคคล (5 ปี)",
      },
      {
        label: "เอกสารทหาร",
        kind: "MILITARY_DOC",
        text: "สถานภาพทางทหาร: ผ่านการเกณฑ์ทหารแล้ว",
      },
      {
        label: "ใบขับขี่รถจักรยานยนต์",
        kind: "MOTORCYCLE_LICENSE",
        text: "",
      },
    ])

    expect(fields).toMatchObject({
      birthDate: "1987-01-01",
      currentAddress: "บ้านเลขที่ 12 หมู่ 3 ตำบลตัวอย่าง อำเภอเมือง จังหวัดกรุงเทพมหานคร",
      educationLevel: "ปริญญาตรี",
      lastInstitution: "มหาวิทยาลัยตัวอย่าง",
      carLicenseType: "รถยนต์ส่วนบุคคล (5 ปี)",
      militaryStatus: "ผ่านการเกณฑ์ทหารแล้ว",
      hasCarLicense: true,
      hasMotorcycleLicense: true,
    })
  })
})

describe("normalizeThaiOcrText", () => {
  it("joins a split sara am back into one character", () => {
    expect(normalizeThaiOcrText("บัตรประจําตัวประชาชน")).toBe("บัตรประจำตัวประชาชน")
    // วรรณยุกต์อยู่ก่อนหรือหลังนิคหิตก็ได้ผลเดียวกัน
    expect(normalizeThaiOcrText("น้ํา")).toBe("น้ำ")
    expect(normalizeThaiOcrText("นํ้า")).toBe("น้ำ")
    expect(normalizeThaiOcrText("ทำงาน น้ำ")).toBe("ทำงาน น้ำ")
  })

  it("recognises an ID card in the photo slot when OCR splits sara am in the header", () => {
    const fields = parseApplicantOcrDocuments([
      {
        label: "รูปถ่าย",
        kind: "PHOTO",
        text: [
          "บัตรประจําตัวประชาชน",
          "ชื่อตัวและชื่อสกุล นาย ทดสอบ ระบบ",
          "เกิดวันที่ 15 ต.ค. 2534",
        ].join("\n"),
      },
    ])

    expect(fields).toMatchObject({ titleTh: "นาย", firstNameTh: "ทดสอบ", lastNameTh: "ระบบ", birthDate: "1991-10-15" })
  })

  it("still keeps a split-sara-am house registration out of the ID card fields", () => {
    const fields = parseApplicantOcrDocuments([
      {
        label: "บัตรประชาชน",
        kind: "ID_CARD",
        isIdCard: true,
        text: [
          "สําเนาทะเบียนบ้าน",
          "ชื่อตัวและชื่อสกุล นาย บิดา สมมติ",
          "เกิดวันที่ 1 มกราคม 2500",
          "ที่อยู่: บ้านเลขที่ 12 หมู่ 3 ตำบลตัวอย่าง อำเภอเมือง จังหวัดกรุงเทพมหานคร",
        ].join("\n"),
      },
    ])

    expect(fields.firstNameTh).toBeUndefined()
    expect(fields.birthDate).toBeUndefined()
    expect(fields.currentAddress).toContain("บ้านเลขที่ 12")
  })
})