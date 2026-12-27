-- Histórico de rolagens de dados.
CREATE TABLE "DiceRoll" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "byMaster" BOOLEAN NOT NULL,
    "secret" BOOLEAN NOT NULL,
    "label" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DiceRoll_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DiceRoll_campaignId_createdAt_idx" ON "DiceRoll"("campaignId", "createdAt");
ALTER TABLE "DiceRoll" ADD CONSTRAINT "DiceRoll_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DiceRoll" ADD CONSTRAINT "DiceRoll_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Sem políticas: a API acessa como dona do banco; o acesso direto do Supabase fica bloqueado.
ALTER TABLE "DiceRoll" ENABLE ROW LEVEL SECURITY;
