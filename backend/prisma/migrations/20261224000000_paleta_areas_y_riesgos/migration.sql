-- CreateTable
CREATE TABLE "catalogo_areas" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalogo_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risks" (
    "id" SERIAL NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "area" TEXT NOT NULL,
    "areaRelacionadaId" INTEGER,
    "probabilidad" TEXT NOT NULL DEFAULT 'MEDIA',
    "impacto" TEXT NOT NULL DEFAULT 'MEDIO',
    "estado" TEXT NOT NULL DEFAULT 'ABIERTO',
    "responsable" TEXT NOT NULL,
    "fechaIdentificacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaCierre" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "risks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_actions" (
    "riskId" INTEGER NOT NULL,
    "actionId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_actions_pkey" PRIMARY KEY ("riskId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "catalogo_areas_nombre_key" ON "catalogo_areas"("nombre");

-- CreateIndex
CREATE INDEX "risks_area_idx" ON "risks"("area");

-- CreateIndex
CREATE INDEX "risk_actions_actionId_idx" ON "risk_actions"("actionId");

-- AddForeignKey
ALTER TABLE "risks" ADD CONSTRAINT "risks_areaRelacionadaId_fkey" FOREIGN KEY ("areaRelacionadaId") REFERENCES "catalogo_areas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_actions" ADD CONSTRAINT "risk_actions_riskId_fkey" FOREIGN KEY ("riskId") REFERENCES "risks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_actions" ADD CONSTRAINT "risk_actions_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Paleta inicial de áreas: áreas de apoyo + los equipos de Fukutsu (mismos nombres que AREAS_LABEL).
-- Idempotente: no duplica si ya existe un área con ese nombre.
INSERT INTO "catalogo_areas" ("nombre", "updatedAt") VALUES
  ('Tecnología', CURRENT_TIMESTAMP),
  ('Data', CURRENT_TIMESTAMP),
  ('Reaseguros', CURRENT_TIMESTAMP),
  ('Contabilidad', CURRENT_TIMESTAMP),
  ('Suscripción', CURRENT_TIMESTAMP),
  ('Comercial', CURRENT_TIMESTAMP),
  ('Riesgos', CURRENT_TIMESTAMP),
  ('Cobranzas - Gestión', CURRENT_TIMESTAMP),
  ('Cobranzas - Operaciones', CURRENT_TIMESTAMP),
  ('Operaciones - Masivos', CURRENT_TIMESTAMP),
  ('Operaciones - Corporativo', CURRENT_TIMESTAMP),
  ('Calidad', CURRENT_TIMESTAMP),
  ('Experiencia de Operaciones', CURRENT_TIMESTAMP)
ON CONFLICT ("nombre") DO NOTHING;

-- Mismo criterio de seguridad que las demás tablas (ver migración 20260728120000_enable_rls):
-- el backend usa el rol "postgres" (BYPASSRLS), así que esto solo cierra el acceso público vía PostgREST.
ALTER TABLE "catalogo_areas" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "risks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "risk_actions" ENABLE ROW LEVEL SECURITY;
