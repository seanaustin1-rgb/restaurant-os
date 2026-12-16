CREATE TABLE "VaultFrontPhoto" (
 "restaurantId" TEXT NOT NULL,
 "venueSpiritId" TEXT NOT NULL,
 "version" TEXT NOT NULL,
 "image" BYTEA NOT NULL,
 "thumb" BYTEA NOT NULL,
 "uploadedBy" TEXT NOT NULL,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("venueSpiritId","restaurantId"),
 FOREIGN KEY ("venueSpiritId","restaurantId") REFERENCES "VenueSpirit"("id","restaurantId") ON DELETE CASCADE ON UPDATE CASCADE
);
ALTER TABLE "VaultFrontPhoto" ENABLE ROW LEVEL SECURITY;
