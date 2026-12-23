import { createHmac } from "node:crypto";
import { isIP } from "node:net";

function parseIp(input: string): { width: number; value: bigint } | null {
  const address = input.trim().toLowerCase();
  if (!address || address.includes("%")) return null;
  if (isIP(address) === 4) {
    return { width: 32, value: address.split(".").reduce((n, byte) => (n << BigInt(8)) | BigInt(byte), BigInt(0)) };
  }
  if (isIP(address) !== 6) return null;
  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const [left, right] = canonical.split("::");
  const a = left ? left.split(":") : [];
  const b = right ? right.split(":") : [];
  const groups = right === undefined ? a : [...a, ...Array<string>(8 - a.length - b.length).fill("0"), ...b];
  const value = groups.reduce((n, group) => (n << BigInt(16)) | BigInt("0x" + group), BigInt(0));
  return value >> BigInt(32) === BigInt(0xffff) ? { width: 32, value: value & BigInt(0xffffffff) } : { width: 128, value };
}

export function vaultClientAddress(headers: Pick<Headers, "get">): string | null {
  // Vercel supplies this header; non-Vercel production is deliberately not trusted.
  const value = process.env.VERCEL === "1" ? headers.get("x-vercel-forwarded-for")
    : process.env.NODE_ENV === "production" ? null : "127.0.0.1";
  return value && parseIp(value) ? value.trim() : null;
}

export function guestNetworkAllowed(address: string, networks: unknown): boolean {
  const ip = parseIp(address);
  if (!ip || !Array.isArray(networks)) return false;
  return networks.some(cidr => {
    if (typeof cidr !== "string") return false;
    const [base, suffix, extra] = cidr.trim().split("/");
    const net = parseIp(base);
    if (!net || net.width !== ip.width || extra !== undefined || !/^\d{1,3}$/.test(suffix ?? "")) return false;
    const prefix = Number(suffix);
    if (prefix < 1 || prefix > net.width) return false;
    const shift = BigInt(net.width - prefix);
    return (net.value >> shift) === (ip.value >> shift);
  });
}

export function vaultIpHash(restaurantId: string, address: string | null): string {
  const secret = process.env.SPIRIT_VAULT_RATE_SECRET?.trim();
  if (!secret) throw new Error("Vault rate limits are not configured");
  const ip = address && parseIp(address);
  const subject = ip ? ip.width + ":" + ip.value.toString(16) : "unknown";
  return createHmac("sha256", secret).update(JSON.stringify([restaurantId, subject])).digest("hex");
}
