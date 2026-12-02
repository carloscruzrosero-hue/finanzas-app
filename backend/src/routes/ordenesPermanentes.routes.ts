import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { FRECUENCIAS_ORDEN } from "../utils/constants";
import { mesActual } from "../utils/fechas";
import { generarPeriodo } from "../utils/ordenesPermanentes";
import { ajustarSaldo, delta } from "../utils/saldo";

const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { activa } = req.query;
    const where: any = {};
    if (activa !== undefined) where.activa = activa === "true";
    const ordenes = await prisma.ordenPermanente.findMany({
      where,
      include: { categoria: true, cuenta: true },
      orderBy: { nombre: "asc" },
    });
    res.json(ordenes);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const orden = await prisma.ordenPermanente.findUnique({
      where: { id: Number(req.params.id) },
      include: { categoria: true, cuenta: true },
    });
    if (!orden) return res.status(404).json({ error: "Orden permanente no encontrada." });
    res.json(orden);
  } catch (err) {
    next(err);
  }
});

const crearOrdenSchema = z.object({
  nombre: z.string().min(1),
  categoriaId: z.number().int(),
  cuentaId: z.number().int(),
  valor: z.number().positive(),
  diaCobroPago: z.number().int().min(1).max(31),
  frecuencia: z.enum(FRECUENCIAS_ORDEN).default("MENSUAL"),
  activa: z.boolean().default(true),
  fechaInicio: z.coerce.date(),
  fechaFin: z.coerce.date().nullable().optional(),
});

router.post("/", async (req, res, next) => {
  try {
    const data = crearOrdenSchema.parse(req.body);
    const orden = await prisma.ordenPermanente.create({ data });
    res.status(201).json(orden);
  } catch (err) {
    next(err);
  }
});

// No se deriva con .partial(): Zod reaplica los .default() de "frecuencia"/"activa" en
// campos ausentes aunque el schema sea parcial, lo que los resetearía silenciosamente
// en cualquier PUT que no los incluya explícitamente (por ejemplo, desactivar una orden
// con { activa: false } estaría bien, pero editar solo "valor" reactivaría la orden).
const actualizarOrdenSchema = z.object({
  nombre: z.string().min(1).optional(),
  categoriaId: z.number().int().optional(),
  cuentaId: z.number().int().optional(),
  valor: z.number().positive().optional(),
  diaCobroPago: z.number().int().min(1).max(31).optional(),
  frecuencia: z.enum(FRECUENCIAS_ORDEN).optional(),
  activa: z.boolean().optional(),
  fechaInicio: z.coerce.date().optional(),
  fechaFin: z.coerce.date().nullable().optional(),
});

// Campos que se copian tal cual a cada Transaccion generada (ver generarPeriodo en
// utils/ordenesPermanentes.ts) — son los únicos que pueden dejar "desactualizado" el
// histórico ya generado si se editan, así que son los únicos que piden confirmar el
// alcance del cambio. diaCobroPago/frecuencia/fechaInicio/fechaFin/activa solo controlan
// la generación futura y no tienen un valor pasado que "corregir".
const CAMPOS_REPLICADOS = ["nombre", "categoriaId", "cuentaId", "valor"] as const;

const aplicarDesdeSchema = z.enum(["TODO", "SIGUIENTE_CORTE"]).optional();

router.put("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.ordenPermanente.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Orden permanente no encontrada." });

    const { aplicarDesde: aplicarDesdeCrudo, ...resto } = req.body ?? {};
    const aplicarDesde = aplicarDesdeSchema.parse(aplicarDesdeCrudo);
    const data = actualizarOrdenSchema.parse(resto);

    const tocaCampoReplicado = CAMPOS_REPLICADOS.some((campo) => campo in data);
    const transaccionesGeneradas = tocaCampoReplicado
      ? await prisma.transaccion.findMany({ where: { ordenPermanenteId: id } })
      : [];

    // Hay histórico generado y el cambio afecta un campo replicado: no se aplica nada
    // todavía, se le pide al frontend que confirme el alcance (ver ModalEditarOrden en
    // OrdenesPermanentes.tsx) — así nunca se corrige "todo" por accidente ni se deja
    // "desde el siguiente corte" sin preguntarlo primero.
    if (tocaCampoReplicado && transaccionesGeneradas.length > 0 && !aplicarDesde) {
      return res.status(409).json({
        error: "Esta orden ya generó transacciones. Indica si el cambio aplica a todo el histórico o solo desde el próximo corte.",
        requiereConfirmacion: true,
        transaccionesAfectadas: transaccionesGeneradas.length,
      });
    }

    if (tocaCampoReplicado && transaccionesGeneradas.length > 0 && aplicarDesde === "TODO") {
      const nuevaCategoria = data.categoriaId
        ? await prisma.categoriaGasto.findUnique({ where: { id: data.categoriaId } })
        : null;
      if (data.categoriaId && !nuevaCategoria) {
        return res.status(400).json({ error: "La categoría indicada no existe." });
      }

      const orden = await prisma.$transaction(async (tx) => {
        const actualizada = await tx.ordenPermanente.update({ where: { id }, data });
        for (const t of transaccionesGeneradas) {
          const tipoNuevo = nuevaCategoria?.tipo ?? t.tipo;
          const valorNuevo = data.valor ?? t.valor;
          const cuentaNueva = data.cuentaId ?? t.cuentaId;
          // Mismo patrón que PUT /transacciones/:id: revierte el efecto anterior en la
          // cuenta original y aplica el nuevo, solo si la transacción está confirmada
          // (las generadas por orden permanente siempre lo están, pero por si alguien la
          // marcó pendiente a mano después).
          if (t.estado === "CONFIRMADA") {
            await ajustarSaldo(tx, t.cuentaId, -delta(t.tipo, t.valor));
            await ajustarSaldo(tx, cuentaNueva, delta(tipoNuevo, valorNuevo));
          }
          await tx.transaccion.update({
            where: { id: t.id },
            data: {
              nombre: data.nombre ?? t.nombre,
              categoriaId: data.categoriaId ?? t.categoriaId,
              cuentaId: cuentaNueva,
              valor: valorNuevo,
              tipo: tipoNuevo,
            },
          });
        }
        return actualizada;
      });
      return res.json(orden);
    }

    // "SIGUIENTE_CORTE", o no hay histórico generado todavía, o el cambio no toca
    // ningún campo replicado: solo se actualiza la orden, las transacciones ya
    // generadas quedan intactas y las próximas generaciones usarán los valores nuevos.
    const orden = await prisma.ordenPermanente.update({ where: { id }, data });
    res.json(orden);
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.ordenPermanente.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Orden permanente no encontrada." });
    await prisma.ordenPermanente.delete({ where: { id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

const generarSchema = z.object({
  mes: z.number().int().min(1).max(12).optional(),
  anio: z.number().int().optional(),
  // Si se indica, genera para todo el rango [mes/anio, hasta] en vez de un solo mes —
  // usado para el "backfill" cuando una orden permanente arranca en un mes ya pasado.
  hasta: z.object({ mes: z.number().int().min(1).max(12), anio: z.number().int() }).optional(),
  ordenId: z.number().int().optional(),
});

router.post("/generar", async (req, res, next) => {
  try {
    const { mes: mesBody, anio: anioBody, hasta, ordenId } = generarSchema.parse(req.body ?? {});
    const inicio = mesBody && anioBody ? { mes: mesBody, anio: anioBody } : mesActual();

    const periodos: { mes: number; anio: number }[] = [inicio];
    if (hasta) {
      let cursor = new Date(inicio.anio, inicio.mes - 1, 1);
      const limite = new Date(hasta.anio, hasta.mes - 1, 1);
      periodos.length = 0;
      while (cursor <= limite) {
        periodos.push({ mes: cursor.getMonth() + 1, anio: cursor.getFullYear() });
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      }
    }

    let generadas: Awaited<ReturnType<typeof generarPeriodo>> = [];
    for (const p of periodos) {
      generadas = generadas.concat(await generarPeriodo(p.mes, p.anio, ordenId));
    }

    res.json({ generadas: generadas.length, transacciones: generadas });
  } catch (err) {
    next(err);
  }
});

export default router;
