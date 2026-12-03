import { parseDateInput, todayDate } from "@/lib/dates"
import type { ApplicantApplicationPreviewData } from "../documents/applicant-application-document"
import { composeFullNameEn, composeFullNameTh, composeLanguageDetail } from "./compose"
import type { ApplicantFormInput } from "./schema"

export function toApplicantApplicationPreview(
  values: ApplicantFormInput,
  applicantPhotoUrl: string | null,
): ApplicantApplicationPreviewData {
  const text = (value: string | null) => value ?? ""
  const nullableText = (value: string | null) => text(value).trim() || null
  const nullableInteger = (value: string | null) => {
    if (!text(value).trim()) return null
    const number = Number(value)
    return Number.isInteger(number) ? number : null
  }

  return {
    appliedAt: parseDateInput(values.appliedAt) ?? todayDate(),
    position: nullableText(values.position),
    expectedSalary: nullableText(values.expectedSalary),
    fullNameTh: composeFullNameTh(text(values.titleTh), text(values.firstNameTh), text(values.lastNameTh)),
    fullNameEn:
      composeFullNameEn(text(values.titleTh), text(values.firstNameEn), text(values.lastNameEn)) || null,
    applicantPhotoUrl,
    nationalId: nullableText(values.nationalId),
    idCardIssuedAt: parseDateInput(values.idCardIssuedAt),
    idCardExpiresAt: parseDateInput(values.idCardExpiresAt),
    birthDate: parseDateInput(values.birthDate),
    weightKg: nullableText(values.weightKg),
    heightCm: nullableText(values.heightCm),
    ethnicity: nullableText(values.ethnicity),
    nationality: nullableText(values.nationality),
    religion: nullableText(values.religion),
    currentAddress: nullableText(values.currentAddress),
    addressNo: nullableText(values.addressNo),
    moo: nullableText(values.moo),
    road: nullableText(values.road),
    subdistrict: nullableText(values.subdistrict),
    district: nullableText(values.district),
    province: nullableText(values.province),
    homePhone: nullableText(values.homePhone),
    mobilePhone: nullableText(values.mobilePhone),
    livingWith: nullableText(values.livingWith),
    residencePhone: nullableText(values.residencePhone),
    fatherName: nullableText(values.fatherName),
    fatherOccupation: nullableText(values.fatherOccupation),
    motherName: nullableText(values.motherName),
    motherOccupation: nullableText(values.motherOccupation),
    siblingsCount: nullableInteger(values.siblingsCount),
    birthOrder: nullableInteger(values.birthOrder),
    maritalStatus: nullableText(values.maritalStatus),
    spouseName: nullableText(values.spouseName),
    spousePhone: nullableText(values.spousePhone),
    childrenCount: nullableInteger(values.childrenCount),
    isPregnant: values.isPregnant,
    pregnancyMonths: nullableInteger(values.pregnancyMonths),
    militaryStatus: nullableText(values.militaryStatus),
    educationLevel: nullableText(values.educationLevel),
    lastInstitution: nullableText(values.lastInstitution),
    institutionProvince: nullableText(values.institutionProvince),
    major: nullableText(values.major),
    gpa: nullableText(values.gpa),
    graduationYear: nullableText(values.graduationYear),
    languageSkills: nullableText(values.languageSkills),
    languageDetail:
      nullableText(
        composeLanguageDetail(
          { speak: text(values.speakLevel), read: text(values.readLevel), write: text(values.writeLevel) },
          text(values.languageDetailRaw),
        ),
      ),
    thaiTypingWpm: nullableInteger(values.thaiTypingWpm),
    englishTypingWpm: nullableInteger(values.englishTypingWpm),
    canUseWord: values.canUseWord,
    canUseExcel: values.canUseExcel,
    canUsePowerpoint: values.canUsePowerpoint,
    otherComputerSkills: nullableText(values.otherComputerSkills),
    otherSkills: nullableText(values.otherSkills),
    hasMotorcycleLicense: values.hasMotorcycleLicense,
    hasCarLicense: values.hasCarLicense,
    carLicenseType: nullableText(values.carLicenseType),
    licenseIssuedAt: parseDateInput(values.licenseIssuedAt),
    licenseExpiresAt: parseDateInput(values.licenseExpiresAt),
    lastEmployer: nullableText(values.lastEmployer),
    lastPosition: nullableText(values.lastPosition),
    lastSalary: nullableText(values.lastSalary),
    lastWorkDuration: nullableText(values.lastWorkDuration),
    leavingReason: nullableText(values.leavingReason),
    jobSource: nullableText(values.jobSource),
    emergencyContactName: nullableText(values.emergencyContactName),
    emergencyContactRelation: nullableText(values.emergencyContactRelation),
    emergencyContactPhone: nullableText(values.emergencyContactPhone),
    hasCriminalRecord: values.hasCriminalRecord,
    criminalRecordDetail: nullableText(values.criminalRecordDetail),
    applicantSignature: nullableText(values.applicantSignature),
    signatureDate: parseDateInput(values.signatureDate),
  }
}
