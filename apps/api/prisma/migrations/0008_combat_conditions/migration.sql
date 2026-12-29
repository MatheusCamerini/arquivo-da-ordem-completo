-- Condições por ficha e iniciativa por campanha.
ALTER TABLE "Character" ADD COLUMN "conditions" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Campaign" ADD COLUMN "combat" JSONB;
