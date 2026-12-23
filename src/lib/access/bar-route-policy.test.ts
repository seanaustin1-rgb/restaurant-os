import { describe, expect, it } from "vitest";
import { BAR_QUEUE_PATH, barOnlyDestination } from "./bar-route-policy";

describe("bar-only routes", () => {
  it.each([BAR_QUEUE_PATH, BAR_QUEUE_PATH + "/print", BAR_QUEUE_PATH + "/status",
    "/admin/spirit-vault/today", "/vault", "/v/example", "/sign-in", "/access/accept"])("allows %s", path => {
    expect(barOnlyDestination(path, true, "GET")).toBe("allow");
  });

  it.each(["/dashboard", "/settings", "/import", "/admin/spirit-vault/audience", "/admin/spirit-vault/photos",
    "/admin/spirit-vault/flights", "/admin/spirit-vault/queue-other"])("blocks %s", path => {
    expect(barOnlyDestination(path, true, "GET")).toBe("redirect");
    expect(barOnlyDestination(path, true, "POST")).toBe("forbid");
  });

  it("rejects API requests and keeps non-bar sessions unchanged", () => {
    expect(barOnlyDestination("/api/plaid/sync", true, "GET")).toBe("forbid");
    expect(barOnlyDestination("/api/plaid/sync", false, "POST")).toBe("allow");
  });
});
