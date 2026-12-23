-- Existing actions have no recorded actor; leave their attribution unset.
ALTER TABLE "GuestFlightRequest" ADD COLUMN "handledBy" TEXT;
ALTER TABLE "VaultVisit" ADD COLUMN "extendedBy" TEXT,
    ADD COLUMN "extendedAt" TIMESTAMP(3);
