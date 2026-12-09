import { describe, expect, it, vi } from "vitest"
import { runAction, UNEXPECTED_ERROR_MESSAGE } from "./run-action"
import { UPLOAD_REQUEST_ERROR } from "./upload-rules"

describe("runAction", () => {
  it("returns the upload fallback for a failed request and preserves the default for other actions", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const fail = async () => { throw new Error("HTTP 413") }
    try {
      await expect(runAction(fail, UPLOAD_REQUEST_ERROR)).resolves.toEqual({ ok: false, error: UPLOAD_REQUEST_ERROR })
      await expect(runAction(fail)).resolves.toEqual({ ok: false, error: UNEXPECTED_ERROR_MESSAGE })
    } finally {
      consoleError.mockRestore()
    }
  })

  it("retains the message returned by the server for a validation failure", async () => {
    const validationError = { ok: false, error: "กรุณาตรวจสอบข้อมูล" } as const
    await expect(runAction(async () => validationError, UPLOAD_REQUEST_ERROR)).resolves.toEqual(validationError)
  })
})
