import { describe, expect, it } from "vitest";
import { redirectCodeOutOfUrl, vaultEntryDestination } from "./credential-url";

const origin = "https://example.test";

describe("legacy Vault entry", () => {
  it.each(["/vault", "/vault/flights", "/vault/flights/flight-1"])("sends %s through the QR entry without echoing k", async path => {
    const response = redirectCodeOutOfUrl(new URL(path + "?k=TESTCODE&count=3&k=SECOND", origin))!;
    expect(response.status).toBe(303);
    const entry = new URL(response.headers.get("location")!);
    expect(entry.pathname).toBe("/v/TESTCODE");
    expect(entry.searchParams.get("to")).toBe(path + "?count=3");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.text()).toBe("");
  });

  it("never redirects an image or the flight submission endpoint", () => {
    expect(redirectCodeOutOfUrl(new URL("/vault/photo?k=TESTCODE", origin))).toBeUndefined();
    expect(redirectCodeOutOfUrl(new URL("/vault/flights/request?k=TESTCODE", origin))).toBeUndefined();
  });

  it.each(["//other.test", "/vault-sibling", "/vault/../../admin", "/vault/photo", "/vault/flights/request"])("rejects return target %s", path => {
    expect(vaultEntryDestination(path, origin).pathname).toBe("/vault");
  });
});
