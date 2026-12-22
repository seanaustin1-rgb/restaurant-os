"use server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { currentVisit } from "@/lib/spirit-vault/visit.server";
import { visitAccountsEnabled } from "@/lib/spirit-vault/visit";

async function identity() {
  if (!visitAccountsEnabled()) throw new Error("Visit accounts are not enabled yet.");
  const restaurantId = process.env.SPIRIT_VAULT_RESTAURANT_ID?.trim();
  const { userId } = await auth(); const user = userId ? await currentUser() : null;
  const email = user?.primaryEmailAddress;
  if (!restaurantId || !userId || user?.id !== userId || !email || email.verification?.status !== "verified")
    throw new Error("Confirm your email before saving your visit.");
  return { restaurantId, userId, email: email.emailAddress };
}

const CONSENT_VERSION = "venue-email-v2";

async function setEmailConsent(
  tx: Prisma.TransactionClient,
  scope: { restaurantId: string; guestId: string },
  email: string,
  optIn: boolean,
) {
  const now = new Date();
  await tx.vaultGuestEmailConsent.updateMany({
    where: { ...scope, withdrawnAt: null, ...(optIn ? { email: { not: email } } : {}) },
    data: { withdrawnAt: now },
  });
  if (!optIn) return;
  const address = { ...scope, email };
  const where = { restaurantId_guestId_email: address };
  const consent = await tx.vaultGuestEmailConsent.findUnique({ where, select: { withdrawnAt: true } });
  if (!consent) {
    await tx.vaultGuestEmailConsent.create({ data: { ...address, consentAt: now, consentVersion: CONSENT_VERSION } });
  } else if (consent.withdrawnAt) {
    await tx.vaultGuestEmailConsent.update({ where, data: { consentAt: now, withdrawnAt: null, consentVersion: CONSENT_VERSION } });
  }
}

export async function saveVisitAccount(input: { enroll?: boolean; consentEmail?: string; displayName?: string; showNameOnFlights?: boolean } = {}) {
  try {
    const who = await identity();
    const visit = await currentVisit(who.restaurantId, false, who.userId);
    if (input.displayName !== undefined && typeof input.displayName !== "string") return { error: "Please check your display name." };
    const displayName = input.displayName?.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
    if (displayName && displayName.length > 60) return { error: "Please use a display name of 60 characters or fewer." };
    await prisma.$transaction(async tx => {
      const existing = await tx.guestProfile.findUnique({ where: { clerkUserId: who.userId },
        include: { vaultPreferences: { where: { restaurantId: who.restaurantId } } } });
      const registered = !!existing?.vaultPreferences.length;
      if (!registered && (input.enroll !== true || input.consentEmail !== who.email))
        throw new Error("Please confirm email-club enrollment for your current verified address.");
      const guest = await tx.guestProfile.upsert({ where: { clerkUserId: who.userId },
        create: { clerkUserId: who.userId, email: who.email, displayName: displayName || null },
        update: { email: who.email, ...(displayName !== undefined ? { displayName: displayName || null } : {}) } });
      const scope = { restaurantId: who.restaurantId, guestId: guest.id };
      if (!registered) await tx.vaultGuestPreference.create({ data: {
        ...scope, showNameOnFlights: input.showNameOnFlights === true,
      } });
      if (!registered) await setEmailConsent(tx, scope, who.email, true);
      else await tx.vaultGuestEmailConsent.updateMany({
        where: { ...scope, email: { not: who.email }, withdrawnAt: null },
        data: { withdrawnAt: new Date() },
      });
      if (visit) {
        const owned = await tx.vaultVisit.updateMany({ where: { id: visit.id, restaurantId: who.restaurantId,
          revokedAt: null, OR: [{ guestId: null }, { guestId: guest.id }] }, data: { guestId: guest.id, claimedAt: new Date() } });
        if (!owned.count) throw new Error("This visit could not be attached to this account.");
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidatePath("/vault/account"); return { saved: !!visit };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return { error: /^(Confirm your email|Visit accounts|Please confirm|This visit)/.test(message) ? message : "Could not save your visit. Please try again." };
  }
}

export async function updateVisitPreferences(input: { marketingOptIn: boolean; consentEmail?: string; showNameOnFlights: boolean; displayName: string }) {
  try {
    const who = await identity();
    if (typeof input.marketingOptIn !== "boolean" || typeof input.showNameOnFlights !== "boolean" || typeof input.displayName !== "string" || input.displayName.trim().length > 60)
      return { error: "Please check your preferences." };
    if (input.marketingOptIn && input.consentEmail !== who.email)
      return { error: "Your verified email changed. Reload before opting in." };
    await prisma.$transaction(async tx => {
      const guest = await tx.guestProfile.findUnique({ where: { clerkUserId: who.userId }, select: { id: true } });
      if (!guest) throw new Error("Account not found");
      const scope = { guestId: guest.id, restaurantId: who.restaurantId };
      const changed = await tx.vaultGuestPreference.updateMany({ where: scope, data: { showNameOnFlights: input.showNameOnFlights } });
      if (!changed.count) throw new Error("Account not found");
      await setEmailConsent(tx, scope, who.email, input.marketingOptIn);
      await tx.guestProfile.update({ where: { id: guest.id }, data: { displayName: input.displayName.replace(/[\u0000-\u001f\u007f]/g, " ").trim() || null } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidatePath("/vault/account"); return {};
  } catch { return { error: "Could not update your preferences. Please try again." }; }
}

export async function forgetVisit(id: string) {
  try {
    const who = await identity();
    if (typeof id !== "string" || id.length > 64) throw new Error("Invalid visit");
    await prisma.$transaction(async tx => {
      const visit = await tx.vaultVisit.findFirst({ where: { id, restaurantId: who.restaurantId, guest: { clerkUserId: who.userId } }, select: { id: true } });
      if (!visit) throw new Error("Visit not found");
      // Keep the restaurant's operational ticket, remove its optional guest name.
      const flights = await tx.guestFlightRequest.findMany({ where: { restaurantId: who.restaurantId, visitId: visit.id }, select: { id: true, reference: true, snapshot: true, updatedAt: true } });
      for (const flight of flights) {
        const snapshot = { ...(flight.snapshot as Record<string, unknown>) }; delete snapshot.guestName; snapshot.name = `Flight ${flight.reference}`;
        // Removing personal linkage is not a new operational handling event.
        await tx.guestFlightRequest.update({ where: { id: flight.id }, data: { visitId: null, updatedAt: flight.updatedAt, snapshot: snapshot as Prisma.InputJsonValue } });
      }
      await tx.vaultVisit.update({ where: { id: visit.id }, data: { guestId: null, claimedAt: null, activity: {} } });
    });
    revalidatePath("/vault/account"); return {};
  } catch { return { error: "Could not remove this visit. Please try again." }; }
}
