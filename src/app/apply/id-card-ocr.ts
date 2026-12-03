import { NAME_TITLES, PROVINCES, RELIGIONS } from "@/app/(app)/applicants/options"
import { isValidThaiNationalId } from "@/lib/validators"

/*
 * แยกข้อความที่ OCR อ่านได้จากรูปบัตรประชาชน (ด้านหน้า) ออกเป็นช่องของใบสมัคร
 * - ไม่มี hook / browser API (ทดสอบด้วย vitest ได้) ส่วนที่เรียก OCR จริงอยู่ที่ id-card-ocr-runner.ts
 * - OCR อ่านผิดได้เสมอ จึงคืนเฉพาะค่าที่ "ดูถูกรูปแบบ" เท่านั้น เช่น
 *   เลขบัตรต้องผ่านหลักตรวจสอบ, วันที่ต้องเป็นวันจริง, จังหวัด/ศาสนา/คำนำหน้าต้องอยู่ในตัวเลือกของฟอร์ม
 *   ค่าที่ไม่แน่ใจปล่อยว่าง (ผู้สมัครกรอกเอง) ดีกว่ากรอกผิด
 * - ฟอร์มเติมให้เฉพาะช่องที่ยังว่าง และแสดงป้ายให้ผู้สมัครตรวจ (apply-form.tsx)
 *
 * หน้าบัตรมีบรรทัดประมาณนี้ (ตัวอย่างปลอม):
 *   เลขประจำตัวประชาชน 1 2345 67890 12 1
 *   ชื่อตัวและชื่อสกุล นาย ทดสอบ ระบบงาน
 *   Name Mr. Todsob   /   Last name Rabobngan
 *   เกิดวันที่ 12 ม.ค. 2530   /   Date of Birth 12 Jan. 1987
 *   ศาสนา พุทธ
 *   ที่อยู่ 99/1 หมู่ที่ 3 ต.บางรักพัฒนา อ.บางบัวทอง จ.นนทบุรี
 *   1 ก.พ. 2565        11 ม.ค. 2574
 *   วันออกบัตร          วันบัตรหมดอายุ
 */

export const ID_CARD_FIELDS = [
  "nationalId",
  "titleTh",
  "firstNameTh",
  "lastNameTh",
  "firstNameEn",
  "lastNameEn",
  "birthDate",
  "idCardIssuedAt",
  "idCardExpiresAt",
  "religion",
  "addressNo",
  "moo",
  "road",
  "subdistrict",
  "district",
  "province",
] as const

export type IdCardField = (typeof ID_CARD_FIELDS)[number]
export type IdCardData = Partial<Record<IdCardField, string>>

/** ชื่อช่องภาษาไทย ใช้บอกผู้สมัครว่ากรอกช่องไหนให้ */
export const ID_CARD_FIELD_LABELS: Record<IdCardField, string> = {
  nationalId: "เลขบัตรประชาชน",
  titleTh: "คำนำหน้า",
  firstNameTh: "ชื่อ",
  lastNameTh: "นามสกุล",
  firstNameEn: "ชื่ออังกฤษ",
  lastNameEn: "นามสกุลอังกฤษ",
  birthDate: "วันเกิด",
  idCardIssuedAt: "วันออกบัตร",
  idCardExpiresAt: "วันบัตรหมดอายุ",
  religion: "ศาสนา",
  addressNo: "บ้านเลขที่",
  moo: "หมู่",
  road: "ถนน/ซอย",
  subdistrict: "ตำบล",
  district: "อำเภอ",
  province: "จังหวัด",
}

const THAI = "฀-๿"
const THAI_WORD = `[${THAI}]+`

const THAI_MONTHS = [
  ["มกราคม", "มค"],
  ["กุมภาพันธ์", "กพ"],
  ["มีนาคม", "มีค"],
  ["เมษายน", "เมย"],
  ["พฤษภาคม", "พค"],
  ["มิถุนายน", "มิย"],
  ["กรกฎาคม", "กค"],
  ["สิงหาคม", "สค"],
  ["กันยายน", "กย"],
  ["ตุลาคม", "ตค"],
  ["พฤศจิกายน", "พย"],
  ["ธันวาคม", "ธค"],
] as const

/** เลขไทย → เลขอารบิก, "ํา" (OCR แยกเป็น 2 ตัว) → "ำ", ยุบช่องว่างซ้ำ, ตัดบรรทัดว่าง */
function normalizeLines(text: string) {
  return text
    .replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
    .replace(/ํา/g, "ำ")
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
}

/** ระยะห่างของคำ (Levenshtein) ใช้จับคู่คำที่ OCR อ่านเพี้ยนเล็กน้อยกับตัวเลือก เช่น จังหวัด */
export function editDistance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = current
    }
  }
  return row[b.length]
}

/** หาตัวเลือกที่ใกล้ที่สุด (ผิดได้ไม่เกินราว 1 ใน 4 ของความยาว) ไม่ใกล้พอ = undefined */
export function closestOption(word: string, options: readonly string[]) {
  const text = word.trim()
  if (!text) return undefined
  let best: { option: string; distance: number } | undefined
  for (const option of options) {
    const distance = editDistance(text, option)
    if (!best || distance < best.distance) best = { option, distance }
  }
  if (!best) return undefined
  const allowed = Math.floor(best.option.length / 4)
  return best.distance <= allowed ? best.option : undefined
}

/** วันที่ (ค.ศ.) → YYYY-MM-DD ถ้าเป็นวันจริง */
function toIsoDate(year: number, month: number, day: number) {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return undefined
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1) return undefined
  return date.toISOString().slice(0, 10)
}

/** ปีบนบัตร: พ.ศ. (24xx-27xx) หรือ ค.ศ. */
function toGregorianYear(year: number) {
  return year >= 2400 ? year - 543 : year
}

function thaiMonthNumber(token: string) {
  const key = token.replace(/[.\s]/g, "")
  if (!key) return undefined
  const index = THAI_MONTHS.findIndex(([full, short]) => key === full || key === short)
  if (index >= 0) return index + 1
  // ชื่อเดือนเต็มที่ OCR อ่านเพี้ยน 1-2 ตัว
  const full = closestOption(key, THAI_MONTHS.map(([name]) => name))
  if (full) return THAI_MONTHS.findIndex(([name]) => name === full) + 1
  // ตัวย่อที่อ่านเพี้ยน 1 ตัว เช่น "กุพ" = กพ ใช้เฉพาะเมื่อใกล้ที่สุดอยู่เดือนเดียว (กข ใกล้ทั้ง กพ กค กย = ไม่เดา)
  if (key.length > 4) return undefined
  const distances = THAI_MONTHS.map(([, short]) => editDistance(key, short))
  const best = Math.min(...distances)
  return best === 1 && distances.filter((d) => d === best).length === 1 ? distances.indexOf(best) + 1 : undefined
}

/** วันที่ภาษาไทยทุกตัวในข้อความ เช่น "12 ม.ค. 2530" → 1987-01-12 */
export function findThaiDates(text: string) {
  const dates: string[] = []
  const pattern = new RegExp(`(\\d{1,2})\\s*([${THAI}.]+(?:\\s?[${THAI}.]+)?)\\s*(\\d{4})`, "g")
  for (const match of text.matchAll(pattern)) {
    const month = thaiMonthNumber(match[2])
    if (!month) continue
    const iso = toIsoDate(toGregorianYear(Number(match[3])), month, Number(match[1]))
    if (iso) dates.push(iso)
  }
  return dates
}

const EN_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

/** วันที่ภาษาอังกฤษบนบัตร เช่น "12 Jan. 1987" (ใต้วันที่ภาษาไทยทุกช่อง) */
export function findEnglishDates(text: string) {
  const dates: string[] = []
  for (const match of text.matchAll(/(\d{1,2})\s*([A-Za-z]{3})[A-Za-z]*\.?\s*(\d{4})/g)) {
    const month = EN_MONTHS.indexOf(match[2].toLowerCase()) + 1
    if (!month) continue
    const iso = toIsoDate(toGregorianYear(Number(match[3])), month, Number(match[1]))
    if (iso) dates.push(iso)
  }
  return dates
}

function findAllDates(text: string) {
  return [...findThaiDates(text), ...findEnglishDates(text)]
}

/** เลขบัตร 13 หลักที่ผ่านหลักตรวจสอบ (ลองทุกกลุ่มตัวเลขที่ยาวพอ) */
function findNationalId(lines: string[]) {
  const preferred = lines.filter((line) => /เลขประจำตัว|Identification/i.test(line))
  for (const line of [...preferred, ...lines, lines.join(" ")]) {
    for (const match of line.matchAll(/\d[\d\s-]{11,30}\d/g)) {
      const digits = match[0].replace(/\D/g, "")
      for (let start = 0; start + 13 <= digits.length; start++) {
        const candidate = digits.slice(start, start + 13)
        if (isValidThaiNationalId(candidate)) return candidate
      }
    }
  }
  return undefined
}

const TITLE_PATTERN = "(นางสาว|น\\.\\s?ส\\.?|นาย|นาง)"

function normalizeTitle(raw: string) {
  if (raw === "นางสาว" || raw.startsWith("น.")) return "นางสาว"
  return NAME_TITLES.some((t) => t.th === raw) ? raw : undefined
}

/**
 * คำที่น่าจะเป็นคำนำหน้าที่ OCR อ่านเพี้ยน 1 ตัว
 * - ใกล้แบบเดียว (นางสาร → นางสาว) = ได้คำนำหน้า
 * - ใกล้หลายแบบ (นาข ใกล้ทั้ง นาย และ นาง) = รู้ว่าเป็นคำนำหน้า แต่ไม่เดาว่าแบบไหน (title ว่าง)
 * - ไม่ใกล้เลย = ไม่ใช่คำนำหน้า (null)
 */
function fuzzyTitle(word: string): { title?: string } | null {
  const titles = NAME_TITLES.map((t) => t.th)
  const distances = titles.map((title) => editDistance(word, title))
  const best = Math.min(...distances)
  if (best > 1) return null
  return distances.filter((d) => d === best).length === 1 ? { title: titles[distances.indexOf(best)] } : {}
}

/** ป้ายบรรทัดชื่อ "ชื่อตัวและชื่อสกุล" (OCR มักอ่านเพี้ยนเป็น ชือ ซื่อ ซื้อ) */
const NAME_LABEL_HINT = /[ชซ]\S?อ|สกุล/

function findThaiName(lines: string[]): IdCardData {
  const thaiWord = new RegExp(`^${THAI_WORD}$`)
  // บรรทัดชื่ออยู่ใต้เลขบัตร 1-3 บรรทัด หรือเป็นบรรทัดที่มีป้าย
  const idLine = lines.findIndex((line) => /\d[\d\s-]{11,30}\d/.test(line))
  const near = idLine >= 0 ? lines.slice(idLine + 1, idLine + 4) : []
  const nameLines = [...new Set([...lines.filter((line) => NAME_LABEL_HINT.test(line)), ...near])]

  const toName = (match: RegExpMatchArray): IdCardData => ({
    titleTh: normalizeTitle(match[1].replace(/\s/g, "")),
    firstNameTh: match[2],
    lastNameTh: match[3],
  })
  for (const line of nameLines) {
    // 1) คำนำหน้าเป็นคำของมันเอง "นาย ทดสอบ ระบบงาน" (ป้ายติดคำนำหน้าได้ เช่น …สกุลนาย จึงไม่บังคับขึ้นต้นคำ)
    const spaced = line.match(new RegExp(`${TITLE_PATTERN}\\s+(${THAI_WORD})\\s+(${THAI_WORD})`))
    if (spaced) return toName(spaced)
    // 2) คำนำหน้าอ่านเพี้ยน: ดู 3 คำสุดท้ายที่เป็นภาษาไทย (คำนำหน้า ชื่อ นามสกุล)
    //    ทำก่อนข้อ 3 เพื่อไม่ให้ "นางสาร" (นางสาว อ่านเพี้ยน) กลายเป็น นาง + ชื่อ "สาร"
    const words = line.replace(/^.*สกุล/, "").split(" ").filter((word) => thaiWord.test(word))
    const fuzzy = words.length >= 3 ? fuzzyTitle(words[words.length - 3]) : null
    if (fuzzy) return { titleTh: fuzzy.title, firstNameTh: words[words.length - 2], lastNameTh: words[words.length - 1] }
    // 3) คำนำหน้าติดกับชื่อ "นายทดสอบ ระบบงาน"
    const glued = line.match(new RegExp(`${TITLE_PATTERN}(${THAI_WORD})\\s+(${THAI_WORD})`))
    if (glued) return toName(glued)
  }

  // ไม่เจอบรรทัดชื่อ: หาทั้งบัตร แต่คำนำหน้าต้องขึ้นต้นคำ (กัน "นาง" ในชื่อตำบล เช่น บางนางเกรง)
  const pattern = new RegExp(`(?:^|\\s)${TITLE_PATTERN}\\s*(${THAI_WORD})\\s+(${THAI_WORD})`)
  for (const line of lines) {
    const match = line.match(pattern)
    if (match) return toName(match)
  }
  return {}
}

const EN_TITLES: Record<string, string> = { mr: "นาย", mrs: "นาง", miss: "นางสาว", ms: "นางสาว" }

function capitalize(word: string) {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

/**
 * ชื่อ-นามสกุลอังกฤษ: "Name Mr. Todsob" / "Last name Rabobngan" (คำนำหน้าอังกฤษใช้เดาคำนำหน้าไทยได้)
 * คำนำหน้ามักอ่านเพี้ยน (Mr. → 1) จึงยอมให้มีคำสั้นๆ 1 คำคั่นก่อนชื่อ แต่ไม่ใช้เดาคำนำหน้า
 */
function findEnglishName(text: string): IdCardData & { titleFromEnglish?: string } {
  // ชื่อต้องไม่ใช่คำนำหน้าเอง ("Name Mr. โอสร๐๒" = ชื่ออ่านไม่ออก ไม่ใช่ชื่อ "Mr")
  const first = text.match(
    /(?<![Ll]ast\s{0,2})\bName\b\s*:?\s*(?:(Miss|Mrs|Ms|Mr)[.,]?\s*|[^\sA-Za-z]{1,3}\s+)?(?!(?:Miss|Mrs|Ms|Mr)\b)([A-Za-z][A-Za-z'-]+)/i,
  )
  const last = text.match(/Last\s*name\s*:?\s*([A-Za-z][A-Za-z'-]+)/i)
  return {
    firstNameEn: first ? capitalize(first[2]) : undefined,
    lastNameEn: last ? capitalize(last[1]) : undefined,
    titleFromEnglish: first?.[1] ? EN_TITLES[first[1].toLowerCase()] : undefined,
  }
}

function findReligion(lines: string[]) {
  for (const line of lines) {
    const match = line.match(new RegExp(`ศาสนา\\s*(${THAI_WORD})`))
    if (!match) continue
    const choices = RELIGIONS.filter((r) => r !== "อื่นๆ" && r !== "ไม่นับถือศาสนา")
    return closestOption(match[1], choices)
  }
  return undefined
}

function yearsBetween(from: string, to: string) {
  return (Date.parse(to) - Date.parse(from)) / (365.25 * 24 * 3600 * 1000)
}

/**
 * วันเกิด / วันออกบัตร / วันหมดอายุ
 * OCR มักอ่านป้ายเพี้ยน (เกิด → เคิด) จึงดูลำดับวันที่ประกอบ: บนบัตรมีวันที่ 3 วัน วันเกิดเก่าสุดเสมอ
 * วันออกบัตรถึงวันหมดอายุห่างกันไม่เกินราว 10 ปี
 * ใช้ทั้งวันที่ไทยและอังกฤษ (บรรทัดอังกฤษช่วยเมื่อชื่อเดือนไทยอ่านเพี้ยน เช่น ก.พ. → aw.)
 */
function findDates(lines: string[], today: string): IdCardData {
  const all = [...new Set(findAllDates(lines.join("\n")))].sort()
  const birthLine = lines.find((line) => /[เแ][กค]ิด|Birth/i.test(line) && findAllDates(line).length)
  let birth = birthLine ? findAllDates(birthLine)[0] : undefined
  if (!birth && all.length >= 3) birth = all[0]
  if (!birth && all.length === 2 && yearsBetween(all[0], all[1]) > 11) birth = all[0]

  const result: IdCardData = {}
  if (birth && birth >= "1900-01-01" && birth < today) result.birthDate = birth

  // วันที่ที่เหลือคือวันออกบัตร (ก่อน) และวันหมดอายุ (หลัง)
  const others = all.filter((date) => date !== birth)
  if (others.length >= 2) {
    const issued = others[0]
    const expires = others[others.length - 1]
    const span = yearsBetween(issued, expires)
    const birthOk = !birth || birth < issued
    if (birthOk && issued <= today && span > 0 && span <= 11) {
      result.idCardIssuedAt = issued
      result.idCardExpiresAt = expires
    }
  }
  return result
}

/** ป้าย "ที่อยู่" ยอมให้สระ/วรรณยุกต์เพี้ยน (OCR อ่านเป็น ทิอยู่, ทีอยู่) */
const ADDRESS_LABEL = /^.*?ท[ั-๎]*อยู่/
/** ไม่เจอป้าย: เริ่มที่บรรทัดแรกที่มี ตำบล/แขวง */
const SUBDISTRICT_MARK = /ตำบล|แขวง|(?:^|\s)ต\./

/** ส่วนที่อยู่ (ตั้งแต่คำว่า "ที่อยู่" จนถึงบรรทัดวันที่ออกบัตร) */
function addressText(lines: string[]) {
  let start = lines.findIndex((line) => ADDRESS_LABEL.test(line))
  if (start < 0) start = lines.findIndex((line) => SUBDISTRICT_MARK.test(line))
  if (start < 0) return ""
  const parts = [lines[start].replace(ADDRESS_LABEL, "")]
  for (const line of lines.slice(start + 1, start + 3)) {
    if (findAllDates(line).length || /วันออกบัตร|วันบัตร|Date of/i.test(line)) break
    parts.push(line)
  }
  return parts.join(" ").trim()
}

/**
 * บ้านเลขที่ = ตัวเลขชุดแรกของที่อยู่ (เช่น 99/1) ที่ไม่ได้ตามหลัง "หมู่"
 * ไม่บังคับให้อยู่ต้นข้อความ เพราะป้าย "ที่อยู่" อ่านเพี้ยนแล้วเหลือเศษหน้าตัวเลขได้ (เช่น "Hoy 99/1")
 */
function findAddressNo(text: string) {
  const words = text.split(" ")
  for (const [index, word] of words.entries()) {
    if (!/^\d+(?:\/\d+)?$/.test(word)) continue
    if (/หม|ม\.|ท[ั-๎]*$/.test(words[index - 1] ?? "")) return undefined
    return word
  }
  return undefined
}

function findAddress(lines: string[]): IdCardData {
  const text = addressText(lines)
  if (!text) return {}
  const B = "(?:^|\\s|\\d)" // ต้นคำ: กัน "อ." ที่อยู่กลางคำอื่น
  const pick = (pattern: string) => text.match(new RegExp(pattern))?.[1]

  const soi = pick(`${B}(?:ซอย|ซ\\.)\\s*([^\\s]+)`)
  const road = pick(`${B}(?:ถนน|ถ\\.)\\s*([^\\s]+)`)
  const roadText = [soi && `ซ.${soi}`, road && `ถ.${road}`].filter(Boolean).join(" ")

  let province = pick(`${B}(?:จังหวัด|จ\\.)\\s*(${THAI_WORD})`)
  province = province ? closestOption(province, PROVINCES) : undefined
  if (!province && /กรุงเทพ/.test(text)) province = "กรุงเทพมหานคร"

  return {
    addressNo: findAddressNo(text),
    // "หมู่ที่" มักถูกอ่านเป็น "หมู่ที" / "หมูที่"
    moo: pick(`${B}(?:หม[ู่]{1,2}(?:\\s*ท[ั-๎]*)?|ม\\.)\\s*(\\d{1,3})(?!\\d)`),
    road: roadText || undefined,
    subdistrict: pick(`${B}(?:ตำบล|แขวง|ต\\.)\\s*(${THAI_WORD})`),
    district: pick(`${B}(?:อำเภอ|เขต|อ\\.)\\s*(${THAI_WORD})`),
    province,
  }
}

/**
 * แยกข้อความจาก OCR ของหน้าบัตรประชาชน → ค่าของช่องใบสมัคร (เฉพาะที่อ่านได้และดูถูกรูปแบบ)
 * today (YYYY-MM-DD) ใช้กันวันเกิด/วันออกบัตรที่เป็นวันอนาคต
 */
export function parseThaiIdCard(text: string, today: string): IdCardData {
  const lines = normalizeLines(text)
  const thaiName = findThaiName(lines)
  const { titleFromEnglish, ...englishName } = findEnglishName(lines.join("\n"))
  const data: IdCardData = {
    nationalId: findNationalId(lines),
    ...thaiName,
    // คำนำหน้าไทยอ่านไม่ออก/กำกวม (นาข) ใช้จาก Mr./Mrs./Miss ในบรรทัดอังกฤษ
    titleTh: thaiName.titleTh ?? titleFromEnglish,
    ...englishName,
    ...findDates(lines, today),
    religion: findReligion(lines),
    ...findAddress(lines),
  }
  // ตัดช่องที่อ่านไม่ได้ออก
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value)) as IdCardData
}
