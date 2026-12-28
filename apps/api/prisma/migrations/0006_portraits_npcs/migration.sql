-- Retratos das fichas e NPCs nos marcadores. Não altera dados existentes.
ALTER TABLE "MapMarker" ADD COLUMN "npcs" JSONB NOT NULL DEFAULT '[]';

CREATE TABLE "CharacterImage" (
    "characterId" UUID NOT NULL,
    "data" BYTEA,
    "url" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CharacterImage_pkey" PRIMARY KEY ("characterId")
);
ALTER TABLE "CharacterImage" ADD CONSTRAINT "CharacterImage_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Sem políticas: a API acessa como dona do banco; o acesso direto do Supabase fica bloqueado.
ALTER TABLE "CharacterImage" ENABLE ROW LEVEL SECURITY;
