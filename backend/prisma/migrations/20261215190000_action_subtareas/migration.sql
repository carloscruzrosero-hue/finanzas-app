-- CreateTable
CREATE TABLE "action_subtasks" (
    "id" SERIAL NOT NULL,
    "actionId" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "completada" BOOLEAN NOT NULL DEFAULT false,
    "fecha" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "action_subtasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "action_subtasks_actionId_idx" ON "action_subtasks"("actionId");

-- AddForeignKey
ALTER TABLE "action_subtasks" ADD CONSTRAINT "action_subtasks_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "actions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mismo criterio de seguridad que las demás tablas (ver migración 20260728120000_enable_rls):
-- el backend usa el rol "postgres" (BYPASSRLS), así que esto solo cierra el acceso público vía PostgREST.
ALTER TABLE "action_subtasks" ENABLE ROW LEVEL SECURITY;

