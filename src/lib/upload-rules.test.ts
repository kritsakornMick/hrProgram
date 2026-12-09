import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { describe, expect, it } from "vitest"
import nextConfig from "../../next.config"
import { checkSubmissionFileSize, getSubmissionFileBytes, MAX_SUBMISSION_BYTES } from "./upload-rules"

describe("upload request limits", () => {
  it("gives Caddy a larger byte limit than Next.js, with room in Next.js for form fields", () => {
    const caddyConfig = readFileSync(new URL("../../Caddyfile", import.meta.url), "utf8")
    const maxSize = caddyConfig.match(/^[ \t]*max_size[ \t]+(\d+)MB[ \t]*$/m)
    expect(maxSize).not.toBeNull()
    // Caddy's MB is decimal, while Next.js uses the binary-based bytes parser.
    const caddyBytes = Number(maxSize?.[1]) * 1_000_000
    const configLimit = nextConfig.experimental?.serverActions?.bodySizeLimit
    const nextSizeParser: { parse: (value: string) => number | null } =
      createRequire(import.meta.url)("next/dist/compiled/bytes")
    const nextBytes = typeof configLimit === "string" ? nextSizeParser.parse(configLimit) : configLimit
    if (typeof nextBytes !== "number") throw new Error("Next.js must configure a request body limit")
    expect(caddyBytes).toBeGreaterThan(nextBytes)
    expect(nextBytes).toBeGreaterThanOrEqual(MAX_SUBMISSION_BYTES)
    expect(nextConfig.experimental?.proxyClientMaxBodySize).toBe(configLimit)
  })
})

describe("getSubmissionFileBytes", () => {
  it("counts the final files, including repeated parts, and ignores text fields", () => {
    const formData = new FormData()
    formData.set("removeIdCard", "1")
    formData.set("photo", new File([new Uint8Array(20)], "original.jpg"))
    formData.set("photo", new File([new Uint8Array(3)], "compressed.webp"))
    formData.append("documents", new File(["12345"], "one.pdf"))
    formData.append("documents", new File(["67"], "two.pdf"))
    expect(getSubmissionFileBytes(formData)).toBe(10)
    expect(getSubmissionFileBytes(new FormData())).toBe(0)
    expect(getSubmissionFileBytes()).toBe(0)
  })

  it("accepts 30 MB and 50 MB and rejects the next byte", () => {
    const formData = new FormData()
    const document = new File([new Uint8Array(MAX_SUBMISSION_BYTES / 10)], "dummy.pdf", { type: "application/pdf" })
    for (let index = 0; index < 6; index += 1) formData.append("documents", document)
    expect(getSubmissionFileBytes(formData)).toBe(30 * 1024 * 1024)
    expect(checkSubmissionFileSize(formData)).toBeNull()
    for (let index = 0; index < 4; index += 1) formData.append("documents", document)
    expect(getSubmissionFileBytes(formData)).toBe(MAX_SUBMISSION_BYTES)
    expect(checkSubmissionFileSize(formData)).toBeNull()
    formData.append("extra", new File([" "], "extra.pdf"))
    expect(checkSubmissionFileSize(formData)).toContain("50 MB")
  })
})
