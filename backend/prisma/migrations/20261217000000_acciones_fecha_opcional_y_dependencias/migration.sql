-- Acciones sin fecha de compromiso obligatoria, y campo libre de "dependencias"
-- (otra área/persona de quien depende la acción).
ALTER TABLE "actions" ADD COLUMN     "dependencias" TEXT,
ALTER COLUMN "fechaCompromiso" DROP NOT NULL;

