CREATE TYPE "MarkerStatus" AS ENUM ('HIDDEN', 'VISIBLE', 'DISCOVERED');

CREATE TABLE "MapFolder" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    CONSTRAINT "MapFolder_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GameMap" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "folderId" UUID,
    "name" TEXT NOT NULL,
    "visible" BOOLEAN NOT NULL DEFAULT false,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "cellSize" INTEGER NOT NULL,
    "fog" BYTEA NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GameMap_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MapImage" (
    "mapId" UUID NOT NULL,
    "data" BYTEA NOT NULL,
    CONSTRAINT "MapImage_pkey" PRIMARY KEY ("mapId")
);

CREATE TABLE "MapMarker" (
    "id" UUID NOT NULL,
    "mapId" UUID NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "publicText" TEXT NOT NULL DEFAULT '',
    "secretText" TEXT NOT NULL DEFAULT '',
    "status" "MarkerStatus" NOT NULL DEFAULT 'HIDDEN',
    "items" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MapMarker_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MapFolder_campaignId_idx" ON "MapFolder"("campaignId");
CREATE INDEX "GameMap_campaignId_idx" ON "GameMap"("campaignId");
CREATE INDEX "MapMarker_mapId_idx" ON "MapMarker"("mapId");

ALTER TABLE "MapFolder" ADD CONSTRAINT "MapFolder_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GameMap" ADD CONSTRAINT "GameMap_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GameMap" ADD CONSTRAINT "GameMap_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "MapFolder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "MapImage" ADD CONSTRAINT "MapImage_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "GameMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MapMarker" ADD CONSTRAINT "MapMarker_mapId_fkey" FOREIGN KEY ("mapId") REFERENCES "GameMap"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sem políticas: o acesso público do Supabase fica bloqueado; só a API acessa.
ALTER TABLE "MapFolder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "GameMap" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MapImage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MapMarker" ENABLE ROW LEVEL SECURITY;
