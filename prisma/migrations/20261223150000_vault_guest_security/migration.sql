ALTER TABLE "VaultVisit"
    ADD COLUMN "accountDayKey" TEXT,
    ADD COLUMN "outsideIpHash" TEXT;

CREATE UNIQUE INDEX "VaultVisit_restaurantId_accountDayKey_dayKey_key"
    ON "VaultVisit"("restaurantId", "accountDayKey", "dayKey");
CREATE UNIQUE INDEX "VaultVisit_restaurantId_outsideIpHash_dayKey_key"
    ON "VaultVisit"("restaurantId", "outsideIpHash", "dayKey");

CREATE TABLE "VaultThrottle" (
    "restaurantId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "lockedUntil" TIMESTAMP(3),
    PRIMARY KEY ("restaurantId", "scope", "subject")
);
CREATE INDEX "VaultThrottle_windowEnd_idx" ON "VaultThrottle"("windowEnd");
ALTER TABLE "VaultThrottle" ENABLE ROW LEVEL SECURITY;
