-- Duas tabelas novas; nada existente muda.
CREATE TABLE "CharacterTokenImage" (
    "characterId" UUID NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CharacterTokenImage_pkey" PRIMARY KEY ("characterId")
);
ALTER TABLE "CharacterTokenImage" ADD CONSTRAINT "CharacterTokenImage_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CharacterTokenImage" ENABLE ROW LEVEL SECURITY;

CREATE TABLE "CampaignDocument" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "mime" TEXT NOT NULL DEFAULT '',
    "data" BYTEA,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignDocument_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CampaignDocument_campaignId_idx" ON "CampaignDocument"("campaignId");
ALTER TABLE "CampaignDocument" ADD CONSTRAINT "CampaignDocument_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CampaignDocument" ENABLE ROW LEVEL SECURITY;
