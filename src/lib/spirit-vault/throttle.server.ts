import { prisma } from "@/lib/prisma";

const HOUR = 3600000;
type CodeScope = "day-code" | "membership-code";

export async function vaultCodeLocked(restaurantId: string, scope: CodeScope, subject: string, now = new Date()) {
  const row = await prisma.vaultThrottle.findUnique({
    where: { restaurantId_scope_subject: { restaurantId, scope, subject } }, select: { lockedUntil: true },
  });
  return !!row?.lockedUntil && row.lockedUntil > now;
}

export async function recordWrongVaultCode(restaurantId: string, scope: CodeScope, subject: string, now = new Date()) {
  const until = new Date(now.getTime() + HOUR);
  await prisma.$executeRaw`
    INSERT INTO "VaultThrottle" ("restaurantId", "scope", "subject", "attempts", "windowEnd")
    VALUES (${restaurantId}, ${scope}, ${subject}, 1, ${until})
    ON CONFLICT ("restaurantId", "scope", "subject") DO UPDATE
    SET "attempts" = CASE WHEN "VaultThrottle"."windowEnd" <= ${now}
                          OR "VaultThrottle"."lockedUntil" <= ${now}
                          THEN 1 ELSE "VaultThrottle"."attempts" + 1 END,
        "windowEnd" = CASE WHEN "VaultThrottle"."windowEnd" <= ${now}
                            OR "VaultThrottle"."lockedUntil" <= ${now}
                            THEN ${until} ELSE "VaultThrottle"."windowEnd" END,
        "lockedUntil" = CASE WHEN "VaultThrottle"."lockedUntil" <= ${now}
                              OR "VaultThrottle"."windowEnd" <= ${now} THEN NULL
                             WHEN "VaultThrottle"."attempts" >= 4 THEN ${until}
                             ELSE NULL END
    WHERE "VaultThrottle"."lockedUntil" IS NULL OR "VaultThrottle"."lockedUntil" <= ${now}
  `;
}

export async function allowVaultActivity(restaurantId: string, visitId: string, now = new Date()) {
  // One conditional update owns the whole window, including concurrent requests.
  const end = new Date(now.getTime() + 60000);
  return (await prisma.$executeRaw`
    INSERT INTO "VaultThrottle" ("restaurantId", "scope", "subject", "attempts", "windowEnd")
    VALUES (${restaurantId}, 'visit-activity', ${visitId}, 1, ${end})
    ON CONFLICT ("restaurantId", "scope", "subject") DO UPDATE
    SET "attempts" = CASE WHEN "VaultThrottle"."windowEnd" <= ${now} THEN 1 ELSE "VaultThrottle"."attempts" + 1 END,
        "windowEnd" = CASE WHEN "VaultThrottle"."windowEnd" <= ${now} THEN ${end} ELSE "VaultThrottle"."windowEnd" END
    WHERE "VaultThrottle"."windowEnd" <= ${now} OR "VaultThrottle"."attempts" < 60
  `) === 1;
}
