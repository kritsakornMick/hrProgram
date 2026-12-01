import "server-only"
import type { GuaranteeContract } from "@/generated/prisma/client"
import { parseDateInput, todayInputValue, toDateInput } from "@/lib/dates"
import { db } from "@/lib/db"
import { emptyToNull, parseId, toInt } from "@/lib/validators"
import { guaranteePartyFields, type GuaranteeContractInput, type GuaranteeContractParsed } from "./schema"
import type { GuaranteeContractParties } from "./types"

/**
 * แปลงข้อมูลจากฐานข้อมูลเป็นค่าในฟอร์ม
 * สัญญาที่บันทึกก่อนมีช่องผู้ถูกค้ำประกัน (employeeName เป็น null) ใช้ข้อมูลจากใบสมัคร (parties) แทน
 */
export function toGuaranteeContractInput(
  record: GuaranteeContract,
  parties: GuaranteeContractParties | null,
): GuaranteeContractInput {
  const contractDate = toDateInput(record.contractDate) || todayInputValue()
  const saved = {
    place: record.place ?? "",
    companyName: record.companyName ?? "",
    employeeName: record.employeeName ?? "",
    employeeAge: record.employeeAge !== null ? String(record.employeeAge) : "",
    employeeNationalId: record.employeeNationalId ?? "",
    employeeAddressNo: record.employeeAddressNo ?? "",
    employeeMoo: record.employeeMoo ?? "",
    employeeRoad: record.employeeRoad ?? "",
    employeeSubdistrict: record.employeeSubdistrict ?? "",
    employeeDistrict: record.employeeDistrict ?? "",
    employeeProvince: record.employeeProvince ?? "",
    employeePhone: record.employeePhone ?? "",
    employeePosition: record.employeePosition ?? "",
    employeeStartDate: toDateInput(record.employeeStartDate),
  }
  return {
    interviewId: String(record.interviewId),
    contractNo: record.contractNo ?? "",
    contractDate,
    guarantorName: record.guarantorName ?? "",
    guarantorAge: record.guarantorAge !== null ? String(record.guarantorAge) : "",
    guarantorNationalId: record.guarantorNationalId ?? "",
    addressNo: record.addressNo ?? "",
    moo: record.moo ?? "",
    road: record.road ?? "",
    subdistrict: record.subdistrict ?? "",
    district: record.district ?? "",
    province: record.province ?? "",
    guarantorPhone: record.guarantorPhone ?? "",
    ...(record.employeeName === null && parties ? guaranteePartyFields(parties, contractDate) : saved),
  }
}

export function toGuaranteeContractData(parsed: GuaranteeContractParsed) {
  const normalized = emptyToNull({
    contractNo: parsed.contractNo,
    place: parsed.place,
    companyName: parsed.companyName,
    guarantorName: parsed.guarantorName,
    guarantorNationalId: parsed.guarantorNationalId,
    addressNo: parsed.addressNo,
    moo: parsed.moo,
    road: parsed.road,
    subdistrict: parsed.subdistrict,
    district: parsed.district,
    province: parsed.province,
    guarantorPhone: parsed.guarantorPhone,
    employeeName: parsed.employeeName,
    employeeNationalId: parsed.employeeNationalId,
    employeeAddressNo: parsed.employeeAddressNo,
    employeeMoo: parsed.employeeMoo,
    employeeRoad: parsed.employeeRoad,
    employeeSubdistrict: parsed.employeeSubdistrict,
    employeeDistrict: parsed.employeeDistrict,
    employeeProvince: parsed.employeeProvince,
    employeePhone: parsed.employeePhone,
    employeePosition: parsed.employeePosition,
  })

  return {
    ...normalized,
    interviewId: Number(parsed.interviewId),
    contractDate: parseDateInput(parsed.contractDate),
    guarantorAge: toInt(parsed.guarantorAge),
    employeeAge: toInt(parsed.employeeAge),
    employeeStartDate: parseDateInput(parsed.employeeStartDate),
  }
}

export async function getGuaranteeContractParties(interviewId: number): Promise<GuaranteeContractParties | null> {
  if (!parseId(interviewId)) return null

  const interview = await db.interview.findFirst({
    where: {
      id: interviewId,
      documentCheck: { applicant: { isDraft: false } },
    },
    select: {
      id: true,
      startDate: true,
      position: true,
      customer: {
        select: {
          name: true,
          company: { select: { nameTh: true } },
        },
      },
      documentCheck: {
        select: {
          applicant: {
            select: {
              id: true,
              fullNameTh: true,
              birthDate: true,
              nationalId: true,
              addressNo: true,
              moo: true,
              road: true,
              subdistrict: true,
              district: true,
              province: true,
              mobilePhone: true,
              homePhone: true,
              position: true,
            },
          },
        },
      },
    },
  })

  if (!interview) return null

  const app = interview.documentCheck.applicant
  return {
    interviewId: interview.id,
    applicantId: app.id,
    applicant: {
      fullName: app.fullNameTh,
      birthDate: toDateInput(app.birthDate),
      nationalId: app.nationalId,
      addressNo: app.addressNo,
      moo: app.moo,
      road: app.road,
      subdistrict: app.subdistrict,
      district: app.district,
      province: app.province,
      phone: app.mobilePhone ?? app.homePhone ?? null,
      position: interview.position ?? app.position ?? null,
      startDate: interview.startDate,
    },
    company: interview.customer?.company ? { nameTh: interview.customer.company.nameTh } : null,
    customer: interview.customer ? { name: interview.customer.name } : null,
  }
}
