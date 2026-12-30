-- Várias figuras por ficha. As que já existem continuam, cada uma ganhando um id.
ALTER TABLE "CharacterTokenImage" ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "CharacterTokenImage" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "CharacterTokenImage" ADD COLUMN "name" TEXT NOT NULL DEFAULT '';
ALTER TABLE "CharacterTokenImage" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "CharacterTokenImage" DROP CONSTRAINT "CharacterTokenImage_pkey";
ALTER TABLE "CharacterTokenImage" ADD CONSTRAINT "CharacterTokenImage_pkey" PRIMARY KEY ("id");
CREATE INDEX "CharacterTokenImage_characterId_idx" ON "CharacterTokenImage"("characterId");
