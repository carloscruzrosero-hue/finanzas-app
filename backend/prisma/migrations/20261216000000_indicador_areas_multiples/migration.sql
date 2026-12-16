-- Indicator.area (un solo valor) -> Indicator.areas (arreglo), mismo patrón que Project.areas.
-- Permite que un indicador compartido entre varias áreas (p.ej. "Costo de póliza (BI)") sea
-- una sola fila en vez de una por área, editable y visible desde cualquiera de sus áreas.

-- 1) Columna nueva, se llena desde la columna vieja antes de borrarla.
ALTER TABLE "indicators" ADD COLUMN "areas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "indicators" SET "areas" = ARRAY["area"]::TEXT[];
ALTER TABLE "indicators" ALTER COLUMN "areas" DROP DEFAULT;

DROP INDEX IF EXISTS "indicators_area_idx";
ALTER TABLE "indicators" DROP COLUMN "area";

-- 2) Consolidación de datos: "Costo de póliza (BI)" existía como 4 filas idénticas (una por
-- área: Experiencia, Calidad, Masivos, Corporativo), todas sin IndicatorValue ni Action
-- asociados todavía (verificado antes de escribir esta migración) — se fusionan en la fila
-- id=23 (Experiencia, la de menor id) asignándole las 4 áreas, y se borran las otras 3.
UPDATE "indicators"
SET "areas" = ARRAY['OPERACIONES_EXPERIENCIA', 'CALIDAD', 'OPERACIONES_MASIVOS', 'OPERACIONES_CORPORATIVO']
WHERE "id" = 23;

DELETE FROM "indicators" WHERE "id" IN (35, 41, 46);
