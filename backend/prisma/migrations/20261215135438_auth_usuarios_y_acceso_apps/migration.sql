-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "rol" TEXT NOT NULL DEFAULT 'USUARIO',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "debeCambiarPassword" BOOLEAN NOT NULL DEFAULT true,
    "intentosFallidos" INTEGER NOT NULL DEFAULT 0,
    "bloqueadoHasta" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_access" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "app" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_access_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "app_access_userId_app_key" ON "app_access"("userId", "app");

-- AddForeignKey
ALTER TABLE "app_access" ADD CONSTRAINT "app_access_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- El linter de seguridad de Supabase marca tablas sin RLS como "publicly accessible" vía
-- PostgREST (ver migraciones 20260728120000_enable_rls / ..._prisma_migrations). El
-- backend se conecta con el rol "postgres" (BYPASSRLS), así que esto no afecta a la app
-- — solo cierra el acceso público anon/authenticated a estas dos tablas nuevas.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app_access" ENABLE ROW LEVEL SECURITY;
