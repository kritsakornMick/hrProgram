const UPLOAD_PATH_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]*(\.[A-Za-z0-9]+)?$/

/** ตรวจแต่ละส่วนของ path หลัง Next.js ถอดรหัส ก่อนนำไปประกอบเป็น path บนดิสก์ */
export function areValidUploadPathSegments(segments: readonly string[]): boolean {
  return segments.length > 0 && segments.every((segment) => UPLOAD_PATH_SEGMENT.test(segment))
}
