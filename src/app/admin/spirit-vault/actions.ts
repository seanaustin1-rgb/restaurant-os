"use server";
import { tastingOverride } from "@/lib/spirit-vault/tasting";
import { pairingLabels } from "@/lib/spirit-vault/pairings";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { Prisma, type SpiritLifecycleStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { OPERATOR_ROLES } from "@/lib/access/roles";
import { validatePublishableSpirit } from "@/lib/spirit-vault/validate";

const ADMIN_PATH = "/admin/spirit-vault";
class SpiritEditError extends Error {}

// Vault content editing is owner-only. Returns the operator's restaurant id.
async function requireVaultOperator(): Promise<string> {
  const { userId } = await auth();
  if (!userId) throw new SpiritEditError("unauthorized");
  const role = await prisma.userRestaurantRole.findFirst({
    where: { clerkUserId: userId, role: { in: [...OPERATOR_ROLES] }, restaurant: { businessType: "RESTAURANT" } },
    select: { restaurantId: true },
  });
  if (!role) throw new SpiritEditError("forbidden");
  return role.restaurantId;
}

const FLAVOR_AXES = ["Sweet", "Oak", "Spice", "Fruit", "Smoke", "Earth", "Herbal"] as const;
const STATUS_RANK: Record<SpiritLifecycleStatus, number> = { DRAFT: 0, REVIEWED: 1, PUBLISHED: 2 };

export interface SpiritEditInput {
  id: string;
  whyWeCarry: string | null;
  seanShort: string | null;
  notes: string | null;
  body: number | null;
  finish: number | null;
  flavor: Record<string, number>;
  topNotes: string[];
  pairings: string[];
  /** Nose / palate / finish. Blank or identical to the published note = inherit it. */
  tasting?: { nose: string | null; palate: string | null; finish: string | null } | null;
  recordStatus: SpiritLifecycleStatus;
  publicationStatus: SpiritLifecycleStatus;
}

function cleanText(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
}

function axis(v: unknown, label: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > 10) throw new SpiritEditError(`${label} must be 0-10`);
  return Math.round(n);
}

function bodyFinish(v: number | null | undefined, label: string): number | null {
  if (v == null || Number.isNaN(v)) return null;
  if (v < 0 || v > 10) throw new SpiritEditError(`${label} must be 0-10`);
  return Math.round(v);
}

export async function updateSpirit(input: SpiritEditInput): Promise<void> {
  const restaurantId = await requireVaultOperator();

  const flavor: Record<string, number> = {};
  for (const a of FLAVOR_AXES) flavor[a] = axis(input.flavor?.[a], a);
  const topNotes = (input.topNotes ?? []).map((s) => s.trim()).filter(Boolean);
  if (topNotes.length !== 3) throw new SpiritEditError("Top notes must have exactly 3 entries");
  const pairings = (input.pairings ?? []).map((s) => s.trim()).filter(Boolean);

  const rec = input.recordStatus;
  const pub = input.publicationStatus;
  if (STATUS_RANK[pub] > STATUS_RANK[rec]) {
    throw new SpiritEditError(`Cannot set publication "${pub}" higher than record status "${rec}"`);
  }

  await prisma.$transaction(async (tx) => {
    const existing = await tx.venueSpirit.findFirst({
      where: { id: input.id, restaurantId },
      include: {
        definition: true,
        offers: { select: { pourSizeOz: true, priceUsd: true, isPrimary: true } },
      },
    });
    if (!existing) throw new SpiritEditError("Spirit listing not found");
    const oldOverrides = existing.overrides && typeof existing.overrides === "object"
      ? existing.overrides as Record<string, unknown> : {};
    const inheritedPairings = pairingLabels(oldOverrides.pairings).length
      ? pairingLabels(oldOverrides.pairings) : pairingLabels(existing.definition.pairings);
    if (pub === "PUBLISHED" && !pairings.length && !inheritedPairings.length)
      throw new SpiritEditError("Published records need at least one pairing");

    // Operator edits are venue-local PRESENTATION overrides. They live on
    // VenueSpirit.overrides and never mutate the shared canonical
    // SpiritDefinition (which other tenants read). A null body/finish means "no
    // venue override — inherit the definition."
    const bodyOverride = bodyFinish(input.body, "Body");
    const finishOverride = bodyFinish(input.finish, "Finish");
    const overrides = {
      body: bodyOverride,
      finish: finishOverride,
      flavor,
      topNotes,
      ...(pairings.length ? { pairings } : oldOverrides.pairings ? { pairings: oldOverrides.pairings } : {}),
    };
    const tasting = tastingOverride(input.tasting, existing.definition.tasting);
    if (tasting) (overrides as Record<string, unknown>).tasting = tasting;
    // Effective (merged) sensory values = venue override when set, else the
    // shared definition. This is what the guest sees, so it's what we validate.
    const effectiveBody = bodyOverride ?? existing.definition.body;
    const effectiveFinish = finishOverride ?? existing.definition.finish;
    const venueData = {
      whyWeCarry: cleanText(input.whyWeCarry),
      seanShort: cleanText(input.seanShort),
      notes: cleanText(input.notes),
      recordStatus: rec,
      publicationStatus: pub,
      reviewedAt: rec !== "DRAFT" ? new Date() : null,
      overrides: overrides as Prisma.InputJsonValue,
    };

    const errors = validatePublishableSpirit({
      definition: {
        ...existing.definition,
        body: effectiveBody,
        finish: effectiveFinish,
        flavor,
        topNotes,
      },
      venueSpirit: {
        ...existing,
        ...venueData,
      },
      offers: existing.offers.map((offer) => ({
        isPrimary: offer.isPrimary,
        pourSizeOz: offer.pourSizeOz == null ? null : Number(offer.pourSizeOz),
        priceUsd: offer.priceUsd == null ? null : Number(offer.priceUsd),
      })),
    });
    if (errors.length) {
      throw new SpiritEditError(errors.map((error) => `${error.field}: ${error.message}`).join("; "));
    }

    // Only the tenant listing is written — shared knowledge stays canonical.
    await tx.venueSpirit.update({
      where: { id: existing.id },
      data: venueData,
    });
  });

  revalidatePath(ADMIN_PATH);
  revalidatePath(`${ADMIN_PATH}/${input.id}`);
  revalidatePath("/vault");
}

/** Expected edit errors must be returned explicitly; production Server Actions hide thrown messages. */
export async function saveSpirit(input: SpiritEditInput): Promise<{ error?: string }> {
  try { await updateSpirit(input); return {}; }
  catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error("Spirit Vault edit failed", error);
    return { error: error instanceof SpiritEditError ? message : "Could not save this bottle. Please try again." };
  }
}

export async function saveVaultFeature(form: FormData): Promise<void> {
  const { userId } = await auth();
  const restaurantId = form.get("restaurantId");
  const slug = form.get("featuredSlug");
  if (!userId || typeof restaurantId !== "string" || typeof slug !== "string" || slug.length > 160)
    throw new Error("Invalid Vault feature selection.");
  await prisma.$transaction(async tx => {
    const operator = await tx.userRestaurantRole.findFirst({
      where: { clerkUserId: userId, restaurantId, role: { in: [...OPERATOR_ROLES] }, restaurant: { businessType: "RESTAURANT" } },
      select: { id: true },
    });
    if (!operator) throw new Error("Forbidden");
    if (slug && !await tx.venueSpirit.findFirst({
      where: { restaurantId, slug, recordStatus: "PUBLISHED", publicationStatus: "PUBLISHED" }, select: { id: true },
    })) throw new Error("Choose a published bottle at this venue.");
    const where = { restaurantId_moduleKey: { restaurantId, moduleKey: "spiritVault" } };
    const previous = await tx.moduleConfig.findUnique({ where, select: { settings: true } });
    const outer = previous?.settings && typeof previous.settings === "object" && !Array.isArray(previous.settings)
      ? previous.settings : {};
    const inner = outer.spiritVault && typeof outer.spiritVault === "object" && !Array.isArray(outer.spiritVault)
      ? outer.spiritVault : {};
    const settings = { ...outer, spiritVault: { ...inner, featuredSlug: slug || null } };
    await tx.moduleConfig.upsert({ where, create: { restaurantId, moduleKey: "spiritVault", isEnabled: false, settings }, update: { settings } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  revalidatePath("/admin/spirit-vault");
}
