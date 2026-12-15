-- CreateTable
CREATE TABLE "actions" (
    "id" SERIAL NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "area" TEXT NOT NULL,
    "indicatorId" INTEGER,
    "responsable" TEXT NOT NULL,
    "fechaCreacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaCompromiso" TIMESTAMP(3) NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTA',
    "pctAvance" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action_comments" (
    "id" SERIAL NOT NULL,
    "actionId" INTEGER NOT NULL,
    "autorUserId" INTEGER,
    "autorNombre" TEXT NOT NULL,
    "comentario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "action_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "actions_area_idx" ON "actions"("area");

-- CreateIndex
CREATE INDEX "actions_indicatorId_idx" ON "actions"("indicatorId");

-- CreateIndex
CREATE INDEX "action_comments_actionId_idx" ON "action_comments"("actionId");

-- AddForeignKey
ALTER TABLE "actions" ADD CONSTRAINT "actions_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "indicators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action_comments" ADD CONSTRAINT "action_comments_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mismo criterio de seguridad que las tablas anteriores (ver migración
-- 20261215135438_auth_usuarios_y_acceso_apps): el backend usa el rol "postgres"
-- (BYPASSRLS), así que esto solo cierra el acceso público vía PostgREST.
ALTER TABLE "actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "action_comments" ENABLE ROW LEVEL SECURITY;
