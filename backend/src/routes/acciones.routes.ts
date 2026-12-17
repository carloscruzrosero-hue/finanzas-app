import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { registrarAuditoria } from "../utils/auditoria";
import { puedeEditarArea } from "../middleware/auth";
import { AREAS, ESTADOS_ACCION, ESTADOS_ACCION_ABIERTOS, type Area } from "../utils/constants";

// Lectura abierta a cualquier usuario con acceso a Fukutsu; creación/edición/comentarios
// solo admins o el EDITOR del área de esa acción (mismo criterio que indicadores.routes.ts).
const router = Router();

function selectAccion() {
  return {
    include: {
      comentarios: { orderBy: { fecha: "desc" as const } },
      subtareas: { orderBy: { createdAt: "asc" as const } },
    },
  };
}

// Con subtareas, el % avance de la acción deja de ser manual: se deriva de cuántas están
// completadas. Sin subtareas, no se toca (sigue siendo el valor que el usuario escribió).
async function recalcularPctAvance(actionId: number) {
  const subtareas = await prisma.actionSubtask.findMany({ where: { actionId } });
  if (subtareas.length === 0) return;
  const completadas = subtareas.filter((s) => s.completada).length;
  const pctAvance = Math.round((completadas / subtareas.length) * 100);
  await prisma.action.update({ where: { id: actionId }, data: { pctAvance } });
}

// "Vencida" no se guarda en BD (ver Action.estado en schema.prisma): se calcula acá a
// partir de estado abierto + fechaCompromiso pasada, para que nunca quede desactualizada.
// Una acción sin fecha de compromiso nunca puede estar vencida.
function conVencida<T extends { estado: string; fechaCompromiso: Date | null }>(accion: T): T & { vencida: boolean } {
  const vencida =
    accion.fechaCompromiso !== null &&
    ESTADOS_ACCION_ABIERTOS.includes(accion.estado as (typeof ESTADOS_ACCION_ABIERTOS)[number]) &&
    accion.fechaCompromiso.getTime() < Date.now();
  return { ...accion, vencida };
}

router.get("/", async (req, res, next) => {
  try {
    const { area, estado, responsable } = req.query as Record<string, string | undefined>;
    if (area && !AREAS.includes(area as Area)) {
      return res.status(400).json({ error: "Área no válida." });
    }

    const acciones = await prisma.action.findMany({
      where: {
        ...(area ? { area } : {}),
        ...(estado ? { estado } : {}),
        ...(responsable ? { responsable: { contains: responsable, mode: "insensitive" } } : {}),
      },
      orderBy: [{ fechaCompromiso: "asc" }],
      ...selectAccion(),
    });

    res.json(acciones.map(conVencida));
  } catch (err) {
    next(err);
  }
});

const crearAccionSchema = z.object({
  titulo: z.string().min(1),
  descripcion: z.string().optional(),
  area: z.enum(AREAS),
  indicatorId: z.number().int().nullable().optional(),
  responsable: z.string().min(1),
  fechaCompromiso: z.coerce.date().nullable().optional(),
  estado: z.enum(ESTADOS_ACCION).default("ABIERTA"),
  pctAvance: z.number().int().min(0).max(100).default(0),
  dependencias: z.string().optional(),
});

router.post("/", async (req, res, next) => {
  try {
    const datos = crearAccionSchema.parse(req.body);
    if (!puedeEditarArea(req.usuario!, datos.area)) {
      return res.status(403).json({ error: "No tiene permisos para crear acciones en esta área." });
    }

    const nueva = await prisma.action.create({ data: datos, ...selectAccion() });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR",
      entidad: "Action",
      entidadId: nueva.id,
      valorNuevo: { titulo: datos.titulo, area: datos.area, responsable: datos.responsable, estado: datos.estado },
    });

    res.status(201).json(conVencida(nueva));
  } catch (err) {
    next(err);
  }
});

const actualizarAccionSchema = z.object({
  titulo: z.string().min(1).optional(),
  descripcion: z.string().nullable().optional(),
  indicatorId: z.number().int().nullable().optional(),
  responsable: z.string().min(1).optional(),
  fechaCompromiso: z.coerce.date().nullable().optional(),
  estado: z.enum(ESTADOS_ACCION).optional(),
  pctAvance: z.number().int().min(0).max(100).optional(),
  dependencias: z.string().nullable().optional(),
});

router.put("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.action.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Acción no encontrada." });
    if (!puedeEditarArea(req.usuario!, existente.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para editar acciones de esta área." });
    }

    const datos = actualizarAccionSchema.parse(req.body);
    const actualizada = await prisma.action.update({ where: { id }, data: datos, ...selectAccion() });

    const camposComparados = Object.fromEntries(Object.keys(datos).map((k) => [k, (existente as Record<string, unknown>)[k]]));
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "Action",
      entidadId: id,
      valorAnterior: camposComparados,
      valorNuevo: datos,
    });

    res.json(conVencida(actualizada));
  } catch (err) {
    next(err);
  }
});

const comentarioSchema = z.object({ comentario: z.string().min(1) });

router.post("/:id/comentarios", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const accion = await prisma.action.findUnique({ where: { id } });
    if (!accion) return res.status(404).json({ error: "Acción no encontrada." });
    if (!puedeEditarArea(req.usuario!, accion.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para comentar acciones de esta área." });
    }

    const { comentario } = comentarioSchema.parse(req.body);
    const nuevo = await prisma.actionComment.create({
      data: { actionId: id, autorUserId: req.usuario!.id, autorNombre: req.usuario!.nombre, comentario },
    });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "COMENTAR",
      entidad: "Action",
      entidadId: id,
      valorNuevo: { comentario },
    });

    res.status(201).json(nuevo);
  } catch (err) {
    next(err);
  }
});

const crearSubtareaSchema = z.object({
  titulo: z.string().min(1),
  fecha: z.coerce.date().nullable().optional(),
});

router.post("/:id/subtareas", async (req, res, next) => {
  try {
    const actionId = Number(req.params.id);
    const accion = await prisma.action.findUnique({ where: { id: actionId } });
    if (!accion) return res.status(404).json({ error: "Acción no encontrada." });
    if (!puedeEditarArea(req.usuario!, accion.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para editar acciones de esta área." });
    }

    const { titulo, fecha } = crearSubtareaSchema.parse(req.body);
    await prisma.actionSubtask.create({ data: { actionId, titulo, fecha: fecha ?? null } });
    await recalcularPctAvance(actionId);

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR_SUBTAREA",
      entidad: "Action",
      entidadId: actionId,
      valorNuevo: { titulo, fecha },
    });

    const actualizada = await prisma.action.findUnique({ where: { id: actionId }, ...selectAccion() });
    res.status(201).json(conVencida(actualizada!));
  } catch (err) {
    next(err);
  }
});

const actualizarSubtareaSchema = z.object({
  titulo: z.string().min(1).optional(),
  completada: z.boolean().optional(),
  fecha: z.coerce.date().nullable().optional(),
});

router.put("/:id/subtareas/:subtareaId", async (req, res, next) => {
  try {
    const actionId = Number(req.params.id);
    const subtareaId = Number(req.params.subtareaId);
    const accion = await prisma.action.findUnique({ where: { id: actionId } });
    if (!accion) return res.status(404).json({ error: "Acción no encontrada." });
    if (!puedeEditarArea(req.usuario!, accion.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para editar acciones de esta área." });
    }
    const subtarea = await prisma.actionSubtask.findUnique({ where: { id: subtareaId } });
    if (!subtarea || subtarea.actionId !== actionId) return res.status(404).json({ error: "Subtarea no encontrada." });

    const datos = actualizarSubtareaSchema.parse(req.body);
    await prisma.actionSubtask.update({ where: { id: subtareaId }, data: datos });
    await recalcularPctAvance(actionId);

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR_SUBTAREA",
      entidad: "Action",
      entidadId: actionId,
      valorAnterior: { titulo: subtarea.titulo, completada: subtarea.completada, fecha: subtarea.fecha },
      valorNuevo: datos,
    });

    const actualizada = await prisma.action.findUnique({ where: { id: actionId }, ...selectAccion() });
    res.json(conVencida(actualizada!));
  } catch (err) {
    next(err);
  }
});

router.delete("/:id/subtareas/:subtareaId", async (req, res, next) => {
  try {
    const actionId = Number(req.params.id);
    const subtareaId = Number(req.params.subtareaId);
    const accion = await prisma.action.findUnique({ where: { id: actionId } });
    if (!accion) return res.status(404).json({ error: "Acción no encontrada." });
    if (!puedeEditarArea(req.usuario!, accion.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para editar acciones de esta área." });
    }
    const subtarea = await prisma.actionSubtask.findUnique({ where: { id: subtareaId } });
    if (!subtarea || subtarea.actionId !== actionId) return res.status(404).json({ error: "Subtarea no encontrada." });

    await prisma.actionSubtask.delete({ where: { id: subtareaId } });
    await recalcularPctAvance(actionId);

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ELIMINAR_SUBTAREA",
      entidad: "Action",
      entidadId: actionId,
      valorAnterior: { titulo: subtarea.titulo },
    });

    const actualizada = await prisma.action.findUnique({ where: { id: actionId }, ...selectAccion() });
    res.json(conVencida(actualizada!));
  } catch (err) {
    next(err);
  }
});

export default router;
