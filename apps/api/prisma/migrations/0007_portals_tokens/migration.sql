-- Portais entre mapas e tokens. Não altera dados existentes.
ALTER TABLE "MapMarker" ADD COLUMN "portalMapId" UUID;
ALTER TABLE "MapMarker" ADD CONSTRAINT "MapMarker_portalMapId_fkey" FOREIGN KEY ("portalMapId") REFERENCES "GameMap"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "MapToken" (
    "id" UUID NOT NULL,
    "mapId" UUID NOT NULL,
    "characterId" UUID NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "MapToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "MapToken_mapId_characterId_key" ON "MapToken"("mapId", "characterId");
CREATE INDEX "MapToken_characterId_idx" ON "MapToken"("characterId");
ALTER TABLE "MapToken" ADD CONSTRAINT "MapToken_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "GameMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MapToken" ADD CONSTRAINT "MapToken_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Sem políticas: a API acessa como dona do banco; o acesso direto do Supabase fica bloqueado.
ALTER TABLE "MapToken" ENABLE ROW LEVEL SECURITY;
