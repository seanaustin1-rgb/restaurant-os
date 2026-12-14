-- AlterTable
ALTER TABLE "GuestFlightRequest" ADD COLUMN     "visitId" TEXT;

-- CreateTable
CREATE TABLE "VaultVisit" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "dayKey" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "guestId" TEXT,
    "claimedAt" TIMESTAMP(3),
    "activity" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "VaultVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VaultGuestPreference" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "marketingOptIn" BOOLEAN NOT NULL DEFAULT false,
    "consentAt" TIMESTAMP(3),
    "withdrawnAt" TIMESTAMP(3),
    "consentVersion" TEXT NOT NULL DEFAULT 'echo-email-v1',
    "showNameOnFlights" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VaultGuestPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "VaultVisit_restaurantId_guestId_startedAt_idx" ON "VaultVisit"("restaurantId", "guestId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "VaultVisit_restaurantId_tokenHash_key" ON "VaultVisit"("restaurantId", "tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "VaultVisit_id_restaurantId_key" ON "VaultVisit"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "VaultGuestPreference_restaurantId_guestId_key" ON "VaultGuestPreference"("restaurantId", "guestId");

-- CreateIndex
CREATE INDEX "GuestFlightRequest_visitId_idx" ON "GuestFlightRequest"("visitId");

-- AddForeignKey
ALTER TABLE "GuestFlightRequest" ADD CONSTRAINT "GuestFlightRequest_visitId_restaurantId_fkey" FOREIGN KEY ("visitId", "restaurantId") REFERENCES "VaultVisit"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultVisit" ADD CONSTRAINT "VaultVisit_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultVisit" ADD CONSTRAINT "VaultVisit_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "GuestProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultGuestPreference" ADD CONSTRAINT "VaultGuestPreference_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VaultGuestPreference" ADD CONSTRAINT "VaultGuestPreference_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "GuestProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "VaultVisit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "VaultGuestPreference" ENABLE ROW LEVEL SECURITY;
