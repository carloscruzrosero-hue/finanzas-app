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

// Dependencias: una lista de { persona, area } (de quién depende la acción y a qué área
// pertenece esa persona — puede ser un área fuera de Fukutsu, p. ej. "Tecnología", por eso
// el área es texto libre y no AREAS). Se guarda serializada como JSON en la columna de
// texto Action.dependencias que ya existía, para no requerir una migración de BD. Las
// acciones creadas antes de este cambio tienen ahí texto libre de una línea: se devuelven
// como una sola dependencia con ese texto en persona y área vacía, para no perderlo.
const dependenciaSchema = z.object({
  persona: z.string().trim().min(1, "Indique el nombre de la persona de la dependencia."),
  area: z.string().trim().min(1, "Indique el área de la dependencia."),
});
const dependenciasSchema = z.array(dependenciaSchema).max(20);
type Dependencia = z.infer<typeof dependenciaSchema>;

function serializarDependencias(deps: Dependencia[] | null | undefined): string | null | undefined {
  if (deps === undefined) return undefined;
  if (deps === null || deps.length === 0) return null;
  return JSON.stringify(deps);
}

function parsearDependencias(texto: string | null): Dependencia[] {
  if (!texto || texto.trim() === "") return [];
  try {
    const valor: unknown = JSON.parse(texto);
    const parseado = dependenciasSchema.safeParse(valor);
    if (parseado.success) return parseado.data;
  } catch {
    // texto libre heredado (ver comentario arriba)
  }
  return [{ persona: texto.trim(), area: "" }];
}

// Responsable: debe ser un usuario activo registrado en el sistema (se elige de una lista
// en el frontend). No se exige acceso a Fukutsu: se pueden asignar acciones a personas que
// no entran a la app. Se sigue guardando el nombre (Action.responsable es texto) para no
// migrar la BD ni romper los filtros por responsable que ya existen.
async function usuariosResponsables() {
  return prisma.user.findMany({
    where: { activo: true },
    select: { id: true, nombre: true },
    orderBy: { nombre: "asc" },
  });
}

async function esResponsableValido(nombre: string): Promise<boolean> {
  const usuarios = await usuariosResponsables();
  return usuarios.some((u) => u.nombre === nombre);
}

// "Vencida" no se guarda en BD (ver Action.estado en schema.prisma): se calcula acá a
// partir de estado abierto + fechaCompromiso pasada, para que nunca quede desactualizada.
// Una acción sin fecha de compromiso nunca puede estar vencida.
function conVencida<T extends { estado: string; fechaCompromiso: Date | null; dependencias: string | null }>(
  accion: T
): Omit<T, "dependencias"> & { vencida: boolean; dependencias: Dependencia[] } {
  const vencida =
    accion.fechaCompromiso !== null &&
    ESTADOS_ACCION_ABIERTOS.includes(accion.estado as (typeof ESTADOS_ACCION_ABIERTOS)[number]) &&
    accion.fechaCompromiso.getTime() < Date.now();
  return { ...accion, vencida, dependencias: parsearDependencias(accion.dependencias) };
}

// Lista para el desplegable de "Responsable" — cualquier usuario con acceso a Fukutsu la
// puede leer (a diferencia de /api/usuarios, que es solo admin), y solo expone id/nombre.
router.get("/responsables", async (_req, res, next) => {
  try {
    res.json(await usuariosResponsables());
  } catch (err) {
    next(err);
  }
});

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
  dependencias: dependenciasSchema.optional(),
});

router.post("/", async (req, res, next) => {
  try {
    const datos = crearAccionSchema.parse(req.body);
    if (!puedeEditarArea(req.usuario!, datos.area)) {
      return res.status(403).json({ error: "No tiene permisos para crear acciones en esta área." });
    }

    if (!(await esResponsableValido(datos.responsable))) {
      return res.status(400).json({ error: "El responsable debe ser un usuario registrado en el sistema." });
    }

    const nueva = await prisma.action.create({
      data: { ...datos, dependencias: serializarDependencias(datos.dependencias) },
      ...selectAccion(),
    });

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
  dependencias: dependenciasSchema.nullable().optional(),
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
    // Solo se valida si cambia: una acción antigua con un responsable escrito a mano (o de
    // un usuario ya desactivado) se puede seguir editando sin forzar a reasignarla.
    if (datos.responsable !== undefined && datos.responsable !== existente.responsable && !(await esResponsableValido(datos.responsable))) {
      return res.status(400).json({ error: "El responsable debe ser un usuario registrado en el sistema." });
    }
    const actualizada = await prisma.action.update({
      where: { id },
      data: { ...datos, dependencias: serializarDependencias(datos.dependencias) },
      ...selectAccion(),
    });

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

// Eliminar una acción creada por error o duplicada. Subtareas y comentarios se borran en
// cascada (onDelete: Cascade en schema.prisma); queda registro en la auditoría con los
// datos principales de la acción eliminada.
router.delete("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.action.findUnique({ where: { id }, include: { subtareas: true, comentarios: true } });
    if (!existente) return res.status(404).json({ error: "Acción no encontrada." });
    if (!puedeEditarArea(req.usuario!, existente.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para eliminar acciones de esta área." });
    }

    await prisma.action.delete({ where: { id } });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ELIMINAR",
      entidad: "Action",
      entidadId: id,
      valorAnterior: {
        titulo: existente.titulo,
        area: existente.area,
        responsable: existente.responsable,
        estado: existente.estado,
        subtareas: existente.subtareas.length,
        comentarios: existente.comentarios.length,
      },
    });

    res.status(204).end();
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
