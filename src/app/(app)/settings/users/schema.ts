import { z } from "zod"
import { ROLES } from "@/lib/permissions"
import { optionalIdString, requiredText } from "@/lib/validators"

/*
 * กติกาตรวจข้อมูลผู้ใช้งานระบบ (ใช้ทั้งในฟอร์มและ Server Action)
 * รหัสผ่านอย่างน้อย 8 ตัวตาม Better Auth (src/lib/auth.ts) และไม่เกิน 128 ตัว
 */

export const MIN_PASSWORD_LENGTH = 8

const password = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `รหัสผ่านต้องมีอย่างน้อย ${MIN_PASSWORD_LENGTH} ตัวอักษร`)
  .max(128, "รหัสผ่านยาวได้ไม่เกิน 128 ตัวอักษร")

const role = z.enum(ROLES, "กรุณาเลือกสิทธิ์การใช้งาน")

export const createUserSchema = z.object({
  name: requiredText("ชื่อผู้ใช้", 150),
  email: z.string().trim().toLowerCase().pipe(z.email("รูปแบบอีเมลไม่ถูกต้อง")),
  password,
  role,
  staffId: optionalIdString("พนักงานที่เลือกไม่ถูกต้อง"),
  departmentId: optionalIdString("ฝ่ายที่เลือกไม่ถูกต้อง"),
})

export const updateUserSchema = z.object({
  role,
  staffId: optionalIdString("พนักงานที่เลือกไม่ถูกต้อง"),
  departmentId: optionalIdString("ฝ่ายที่เลือกไม่ถูกต้อง"),
})

export const resetPasswordSchema = z.object({ password })

export type CreateUserInput = z.infer<typeof createUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

export const emptyUser: CreateUserInput = { name: "", email: "", password: "", role: "viewer", staffId: "", departmentId: "" }
