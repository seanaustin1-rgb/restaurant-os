import { beforeEach, expect, it, vi } from "vitest";
const h = vi.hoisted(() => ({ user: vi.fn(), auth: vi.fn(), visit: vi.fn(), profile: vi.fn(), upsert: vi.fn(), preference: vi.fn(), claim: vi.fn(), updatePreference: vi.fn(), updateProfile: vi.fn(), ownedVisit: vi.fn(), flights: vi.fn(), updateFlight: vi.fn(), clearVisit: vi.fn(), emailFind: vi.fn(), emailCreate: vi.fn(), emailWithdraw: vi.fn(), emailRenew: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: h.auth, currentUser: h.user }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/spirit-vault/visit.server", () => ({ currentVisit: h.visit }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: async (fn: (tx: unknown) => unknown) => fn({
  guestProfile: { findUnique: h.profile, upsert: h.upsert, update: h.updateProfile },
  vaultGuestPreference: { create: h.preference, updateMany: h.updatePreference }, vaultVisit: { updateMany: h.claim, findFirst: h.ownedVisit, update: h.clearVisit },
  vaultGuestEmailConsent: { findUnique: h.emailFind, create: h.emailCreate, updateMany: h.emailWithdraw, update: h.emailRenew },
  guestFlightRequest: { findMany: h.flights, update: h.updateFlight },
}) } }));
import { saveVisitAccount, updateVisitPreferences, forgetVisit } from "./actions";
beforeEach(() => {
  vi.resetAllMocks(); vi.stubEnv("SPIRIT_VAULT_VISIT_ACCOUNTS_ENABLED", "true"); vi.stubEnv("SPIRIT_VAULT_RESTAURANT_ID", "echo");
  h.auth.mockResolvedValue({ userId: "user" }); h.user.mockResolvedValue({ id: "user", primaryEmailAddress: { emailAddress: "verified@example.com", verification: { status: "verified" } } });
  h.visit.mockResolvedValue({ id: "visit", expiresAt: new Date("2026-12-14T20:00:00Z") }); h.profile.mockResolvedValue(null);
  h.upsert.mockResolvedValue({ id: "guest" }); h.claim.mockResolvedValue({ count: 1 }); h.updatePreference.mockResolvedValue({ count: 1 });
});
it("requires verified email and explicit enrollment before creating a free account", async () => {
  expect(await saveVisitAccount()).toHaveProperty("error"); expect(h.upsert).not.toHaveBeenCalled();
  h.user.mockResolvedValue({ id: "user", primaryEmailAddress: { emailAddress: "unverified@example.com", verification: { status: "unverified" } } });
  expect(await saveVisitAccount({ enroll: true, consentEmail: "verified@example.com" })).toHaveProperty("error"); expect(h.upsert).not.toHaveBeenCalled();
});
it("attaches only the cookie-proven visit to the verified account without extending expiry or granting membership", async () => {
  expect(await saveVisitAccount({ enroll: true, consentEmail: "verified@example.com", displayName: "Sean" })).toEqual({ saved: true });
  expect(h.upsert.mock.calls[0][0].create).toMatchObject({ clerkUserId: "user", email: "verified@example.com", displayName: "Sean" });
  expect(h.preference.mock.calls[0][0].data).toMatchObject({ restaurantId: "echo", guestId: "guest", showNameOnFlights: false });
  expect(h.emailCreate).toHaveBeenCalledWith({ data: { restaurantId: "echo", guestId: "guest", email: "verified@example.com", consentAt: expect.any(Date), consentVersion: "venue-email-v2" } });
  expect(h.claim.mock.calls[0][0].where).toMatchObject({ id: "visit", restaurantId: "echo", OR: [{ guestId: null }, { guestId: "guest" }] });
  expect(h.claim.mock.calls[0][0].data).not.toHaveProperty("expiresAt");
});
it("never takes a visit owned by another account and never resubscribes a returning guest implicitly", async () => {
  h.claim.mockResolvedValue({ count: 0 }); expect(await saveVisitAccount({ enroll: true, consentEmail: "verified@example.com" })).toHaveProperty("error");
  h.claim.mockResolvedValue({ count: 1 }); h.profile.mockResolvedValue({ id: "guest", vaultPreferences: [{ marketingOptIn: false }] }); h.preference.mockClear();
  expect(await saveVisitAccount()).toEqual({ saved: true }); expect(h.preference).not.toHaveBeenCalled();
});
it("records a venue-specific withdrawal while preserving the account and saved history", async () => {
  h.profile.mockResolvedValue({ id: "guest" });
  expect(await updateVisitPreferences({ marketingOptIn: false, showNameOnFlights: false, displayName: "Sean" })).toEqual({});
  expect(h.emailWithdraw.mock.calls[0][0]).toEqual({ where: { restaurantId: "echo", guestId: "guest", withdrawnAt: null }, data: { withdrawnAt: expect.any(Date) } });
  expect(h.emailCreate).not.toHaveBeenCalled();
  expect(h.claim).not.toHaveBeenCalled();
});
it("removes only the authenticated owner's visit and prevents removed tickets reappearing on a later claim", async () => {
  h.ownedVisit.mockResolvedValueOnce(null);
  expect(await forgetVisit("other-visit")).toHaveProperty("error"); expect(h.flights).not.toHaveBeenCalled();
  h.ownedVisit.mockResolvedValue({ id: "own-visit" });
  const handledAt = new Date("2026-12-13T20:00:00Z");
  h.flights.mockResolvedValue([{ id: "ticket", reference: "ABC12345", updatedAt: handledAt, snapshot: { guestName: "Sean", name: "Sean's flight", pours: ["rye"] } }]);
  expect(await forgetVisit("own-visit")).toEqual({});
  expect(h.ownedVisit.mock.calls[1][0].where).toEqual({ id: "own-visit", restaurantId: "echo", guest: { clerkUserId: "user" } });
  expect(h.updateFlight.mock.calls[0][0]).toMatchObject({ where: { id: "ticket" }, data: { visitId: null, updatedAt: handledAt, snapshot: { name: "Flight ABC12345", pours: ["rye"] } } });
  expect(h.updateFlight.mock.calls[0][0].data.snapshot).not.toHaveProperty("guestName");
  expect(h.clearVisit.mock.calls[0][0].data).toEqual({ guestId: null, claimedAt: null, activity: {} });
});

it("withdraws an old address only at this venue without enrolling the newly verified address", async () => {
  h.profile.mockResolvedValue({ id: "guest", vaultPreferences: [{}] });
  expect(await saveVisitAccount()).toEqual({ saved: true });
  expect(h.emailWithdraw).toHaveBeenCalledWith({
    where: { restaurantId: "echo", guestId: "guest", email: { not: "verified@example.com" }, withdrawnAt: null },
    data: { withdrawnAt: expect.any(Date) },
  });
  expect(h.emailCreate).not.toHaveBeenCalled();
  expect(h.emailRenew).not.toHaveBeenCalled();
});

it("rejects consent from a form opened before the verified address changed", async () => {
  h.profile.mockResolvedValue({ id: "guest" });
  const input = { marketingOptIn: true, showNameOnFlights: false, displayName: "Sean", consentEmail: "old@example.com" };
  expect(await updateVisitPreferences(input)).toHaveProperty("error");
  expect(h.emailWithdraw).not.toHaveBeenCalled();
  expect(h.emailCreate).not.toHaveBeenCalled();
});

it("does not rewrite consent when a subscribed guest edits an unrelated preference", async () => {
  h.profile.mockResolvedValue({ id: "guest" });
  h.emailFind.mockResolvedValue({ withdrawnAt: null });
  expect(await updateVisitPreferences({ marketingOptIn: true, showNameOnFlights: true, displayName: "Sean",
    consentEmail: "verified@example.com" })).toEqual({});
  expect(h.emailFind).toHaveBeenCalledWith({ where: { restaurantId_guestId_email: {
    restaurantId: "echo", guestId: "guest", email: "verified@example.com",
  } }, select: { withdrawnAt: true } });
  expect(h.emailCreate).not.toHaveBeenCalled();
  expect(h.emailRenew).not.toHaveBeenCalled();
});
