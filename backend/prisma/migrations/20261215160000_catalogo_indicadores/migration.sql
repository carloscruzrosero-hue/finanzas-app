-- CreateTable
CREATE TABLE "indicators" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "direccion" TEXT NOT NULL DEFAULT 'MAS_ALTO_MEJOR',
    "metaDefecto" DOUBLE PRECISION,
    "umbralVerde" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "umbralAmarillo" DOUBLE PRECISION NOT NULL DEFAULT 90,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "indicators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicator_values" (
    "id" SERIAL NOT NULL,
    "indicatorId" INTEGER NOT NULL,
    "anio" INTEGER NOT NULL,
    "mes" INTEGER NOT NULL,
    "real" DOUBLE PRECISION,
    "meta" DOUBLE PRECISION,
    "actualizadoPorId" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "indicator_values_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "indicators_area_idx" ON "indicators"("area");

-- CreateIndex
CREATE UNIQUE INDEX "indicator_values_indicatorId_anio_mes_key" ON "indicator_values"("indicatorId", "anio", "mes");

-- AddForeignKey
ALTER TABLE "indicator_values" ADD CONSTRAINT "indicator_values_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "indicators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mismo criterio de seguridad que las tablas anteriores (ver migración
-- 20261215135438_auth_usuarios_y_acceso_apps): el backend usa el rol "postgres"
-- (BYPASSRLS), así que esto solo cierra el acceso público vía PostgREST.
ALTER TABLE "indicators" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "indicator_values" ENABLE ROW LEVEL SECURITY;
