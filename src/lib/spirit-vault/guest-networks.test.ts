import { afterEach, expect, it, vi } from "vitest";
import { guestNetworkAllowed, vaultClientAddress, vaultIpHash } from "./guest-networks";
afterEach(() => vi.unstubAllEnvs());
it("matches only genuine CIDR members and handles IPv4-mapped IPv6", () => {
  expect(guestNetworkAllowed("::ffff:192.0.2.33", ["192.0.2.0/24"])).toBe(true);
  expect(guestNetworkAllowed("2001:db8:1::f", ["2001:db8:1::/48"])).toBe(true);
  expect(guestNetworkAllowed("192.0.3.1", ["192.0.2.0/24", "0.0.0.0/0", "junk"])).toBe(false);
});
it("uses the platform address, rejects chains, and never returns a raw address as the key", () => {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("SPIRIT_VAULT_RATE_SECRET", "fixture");
  const headers = new Headers({ "x-forwarded-for": "192.0.2.3", "x-vercel-forwarded-for": "2001:db8::1" });
  expect(vaultClientAddress(headers)).toBe("2001:db8::1");
  headers.set("x-vercel-forwarded-for", "192.0.2.1, 192.0.2.2");
  expect(vaultClientAddress(headers)).toBeNull();
  expect(vaultIpHash("echo", "2001:db8::1")).toBe(vaultIpHash("echo", "2001:0db8:0:0:0:0:0:1"));
  expect(vaultIpHash("echo", "192.0.2.1")).not.toBe(vaultIpHash("other", "192.0.2.1"));
});
