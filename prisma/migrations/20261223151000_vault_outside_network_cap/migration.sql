DROP INDEX "VaultVisit_restaurantId_outsideIpHash_dayKey_key";
CREATE INDEX "VaultVisit_outside_ip_day_idx" ON "VaultVisit"("restaurantId", "outsideIpHash", "dayKey");
