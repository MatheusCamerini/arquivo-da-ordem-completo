-- Regras da mesa escritas pelo mestre.
CREATE TABLE "CampaignRule" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CampaignRule_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CampaignRule_campaignId_idx" ON "CampaignRule"("campaignId");
ALTER TABLE "CampaignRule" ADD CONSTRAINT "CampaignRule_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Sem políticas: a API acessa como dona do banco; o acesso direto do Supabase fica bloqueado.
ALTER TABLE "CampaignRule" ENABLE ROW LEVEL SECURITY;
