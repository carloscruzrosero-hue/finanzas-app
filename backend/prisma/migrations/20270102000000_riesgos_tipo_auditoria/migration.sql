-- Distingue los registros de la pestaña "Riesgos / Auditoría": RIESGO | AUDITORIA.
-- Los registros existentes quedan como RIESGO.
ALTER TABLE "risks" ADD COLUMN "tipo" TEXT NOT NULL DEFAULT 'RIESGO';
