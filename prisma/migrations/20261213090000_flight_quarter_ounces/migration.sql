-- Preserve existing servings and support exact 0.75 oz flight items.
ALTER TABLE "SpiritFlightItem" ALTER COLUMN "pourSizeOz" TYPE DECIMAL(5,2);
