CREATE TABLE "GuestFlightRequest" (
  "id" TEXT NOT NULL,
  "restaurantId" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "selectionHash" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "snapshot" JSONB NOT NULL,
  "rateKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "printedAt" TIMESTAMP(3),
  CONSTRAINT "GuestFlightRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GuestFlightRequest_status_check" CHECK ("status" IN ('PENDING', 'PRINTED', 'CANCELLED')),
  CONSTRAINT "GuestFlightRequest_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "GuestFlightRequest_restaurantId_requestKey_key" ON "GuestFlightRequest"("restaurantId", "requestKey");
CREATE UNIQUE INDEX "GuestFlightRequest_restaurantId_reference_key" ON "GuestFlightRequest"("restaurantId", "reference");
CREATE INDEX "GuestFlightRequest_restaurantId_status_createdAt_idx" ON "GuestFlightRequest"("restaurantId", "status", "createdAt");
CREATE INDEX "GuestFlightRequest_restaurantId_rateKey_createdAt_idx" ON "GuestFlightRequest"("restaurantId", "rateKey", "createdAt");
-- Prisma uses the owner connection. The public Data API must not expose the queue.
ALTER TABLE "GuestFlightRequest" ENABLE ROW LEVEL SECURITY;
