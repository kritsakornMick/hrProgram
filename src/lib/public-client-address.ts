import { isIP } from "node:net"

/** จัดกลุ่ม IPv6 ตาม /64 และนับ IPv4-mapped ร่วมกับ IPv4 เดียวกัน */
export function normalizePublicClientAddress(address: string | undefined): string {
  if (!address) return "unknown"
  const version = isIP(address)
  if (version === 4) return address
  if (version !== 6) return "unknown"

  const host = address.split("%")[0]
  const canonical = new URL(`http://[${host}]`).hostname.slice(1, -1)
  const mapped = /^::ffff:([0-9a-f]+):([0-9a-f]+)$/.exec(canonical)
  if (mapped) {
    const bytes = Buffer.alloc(4)
    bytes.writeUInt16BE(Number.parseInt(mapped[1], 16), 0)
    bytes.writeUInt16BE(Number.parseInt(mapped[2], 16), 2)
    return Array.from(bytes).join(".")
  }

  const [head, tail] = canonical.split("::")
  const groups = head ? head.split(":") : []
  const trailingGroups = tail ? tail.split(":") : []
  if (tail !== undefined) {
    groups.push(...Array<string>(8 - groups.length - trailingGroups.length).fill("0"), ...trailingGroups)
  }
  return `${groups.slice(0, 4).join(":")}::/64`
}
