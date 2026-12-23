-- Do not infer historical consent from GuestProfile.email: it is mutable.
CREATE TABLE "VaultGuestEmailConsent" (
    "restaurantId" TEXT NOT NULL,
    "guestId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "withdrawnAt" TIMESTAMP(3),
    "consentVersion" TEXT NOT NULL,
    CONSTRAINT "VaultGuestEmailConsent_pkey" PRIMARY KEY ("restaurantId", "guestId", "email"),
    CONSTRAINT "VaultGuestEmailConsent_restaurantId_guestId_fkey"
      FOREIGN KEY ("restaurantId", "guestId") REFERENCES "VaultGuestPreference"("restaurantId", "guestId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "VaultGuestEmailConsent" ENABLE ROW LEVEL SECURITY;
