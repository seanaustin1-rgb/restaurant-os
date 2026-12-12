-- Published-source tasting note on the shared spirit definition.
-- IF NOT EXISTS: applied by hand in the Supabase SQL editor on 2026-12-12 before merge;
-- a later `prisma migrate deploy` just records it.
ALTER TABLE "SpiritDefinition" ADD COLUMN IF NOT EXISTS "tasting" JSONB;
