CREATE TYPE "CharacterKind" AS ENUM ('PC', 'NPC', 'THREAT');

CREATE TABLE "Character" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "kind" "CharacterKind" NOT NULL,
    "ownerId" UUID,
    "name" TEXT NOT NULL,
    "inCreation" BOOLEAN NOT NULL DEFAULT false,
    "revealed" BOOLEAN NOT NULL DEFAULT false,
    "publicInfo" TEXT NOT NULL DEFAULT '',
    "data" JSONB NOT NULL,
    "pv" INTEGER NOT NULL DEFAULT 0,
    "pe" INTEGER NOT NULL DEFAULT 0,
    "san" INTEGER NOT NULL DEFAULT 0,
    "pvTemp" INTEGER NOT NULL DEFAULT 0,
    "peTemp" INTEGER NOT NULL DEFAULT 0,
    "sanTemp" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Character_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Character_campaignId_idx" ON "Character"("campaignId");
CREATE INDEX "Character_ownerId_idx" ON "Character"("ownerId");

ALTER TABLE "Character" ADD CONSTRAINT "Character_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Character" ADD CONSTRAINT "Character_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Sem políticas: o acesso público do Supabase fica bloqueado; só a API acessa.
ALTER TABLE "Character" ENABLE ROW LEVEL SECURITY;
