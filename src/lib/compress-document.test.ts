import { describe, expect, it, vi } from "vitest"
import { compressPdf, readPdfImages, scaleInEighths } from "./compress-document"

const { execFile } = vi.hoisted(() => ({ execFile: vi.fn() }))
vi.mock("node:child_process", () => ({ execFile }))

const pdf = (extra = "") => new TextEncoder().encode(`%PDF-1.4\n${extra}`)

describe("compressPdf", () => {
  it("server ไม่มีโปรแกรมย่อ ใช้ไฟล์เดิม", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    execFile.mockImplementation((_command, _args, _options, callback) =>
      callback(Object.assign(new Error("missing"), { code: "ENOENT" })),
    )
    const original = pdf()
    expect(await compressPdf(original)).toBe(original)
    expect(execFile).toHaveBeenCalledTimes(1)
  })

  it.each(["/ByteRange [0 1 2 3]", "/Encrypt 5 0 R"])("ไม่แตะ PDF ที่มีลายเซ็นหรือรหัสผ่าน (%s)", async (extra) => {
    execFile.mockClear()
    const original = pdf(extra)
    expect(await compressPdf(original)).toBe(original)
    expect(execFile).not.toHaveBeenCalled()
  })
})

describe("เลือกรูปที่จะย่อ", () => {
  it("ด้านยาวหลังย่อไม่ต่ำกว่าเป้า และไม่ขยายรูปเล็ก", () => {
    expect(scaleInEighths(3508)).toBe(4)
    expect(scaleInEighths(1000)).toBe(8)
    expect(scaleInEighths(100_000)).toBe(1)
  })

  it("เลือกเฉพาะรูป JPEG ที่ไม่มีการตีความสีพิเศษ", () => {
    const image = { "/Subtype": "/Image", "/Filter": "/DCTDecode", "/Width": 10, "/Height": 20 }
    const stream = (dict: object) => ({ stream: { dict, datafile: "x" } })
    const { images } = readPdfImages({
      qpdf: [
        { jsonversion: 2 },
        {
          "obj:1 0 R": stream(image),
          "obj:2 0 R": stream({ ...image, "/Decode": [1, 0] }),
          "obj:3 0 R": stream({ ...image, "/Filter": "/FlateDecode" }),
          "obj:4 0 R": stream({ "/Length": 4 }),
          "obj:5 0 R": { value: 1 },
        },
      ],
    })
    expect(images).toMatchObject([{ key: "obj:1 0 R", width: 10, height: 20 }])
  })
})
