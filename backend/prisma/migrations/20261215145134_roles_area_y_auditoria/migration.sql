-- AlterTable: el default de nuevos usuarios pasa de USUARIO a LECTOR (ver ROLES_USUARIO
-- en utils/constants.ts) — no afecta filas existentes, que ya tienen un rol explícito.
ALTER TABLE "users" ALTER COLUMN "rol" SET DEFAULT 'LECTOR';

-- CreateTable
CREATE TABLE "user_area_roles" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "area" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_area_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" SERIAL NOT NULL,
    "actorUserId" INTEGER,
    "actorNombre" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" INTEGER,
    "valorAnterior" JSONB,
    "valorNuevo" JSONB,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_area_roles_userId_area_key" ON "user_area_roles"("userId", "area");

-- CreateIndex
CREATE INDEX "audit_log_entidad_entidadId_idx" ON "audit_log"("entidad", "entidadId");

-- AddForeignKey
ALTER TABLE "user_area_roles" ADD CONSTRAINT "user_area_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mismo criterio de seguridad que las tablas anteriores (ver migración
-- 20261215135438_auth_usuarios_y_acceso_apps): el backend usa el rol "postgres"
-- (BYPASSRLS), así que esto solo cierra el acceso público vía PostgREST.
ALTER TABLE "user_area_roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;
