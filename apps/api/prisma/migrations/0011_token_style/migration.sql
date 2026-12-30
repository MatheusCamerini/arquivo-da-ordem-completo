-- Aparência do token de cada ficha. Só uma coluna nova; nada existente muda.
ALTER TABLE "Character" ADD COLUMN "tokenStyle" JSONB NOT NULL DEFAULT '{}';
