import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { registrarAuditoria } from "../utils/auditoria";
import { puedeEditarProyecto, requireRole } from "../middleware/auth";
import { AREAS, ESTADOS_HITO, ESTADOS_PROYECTO, type Area } from "../utils/constants";

// Lectura abierta a cualquier usuario con acceso a Fukutsu (ver sección 4 del prompt);
// edición solo del owner o un admin (puedeEditarProyecto), nunca por área como
// indicadores/acciones — un proyecto puede tocar varias áreas a la vez.
const router = Router();

function selectProyecto() {
  return {
    include: {
      owner: { select: { id: true, nombre: true } },
      hitos: { orderBy: { fecha: "asc" as const } },
      bitacora: { orderBy: { fecha: "desc" as const } },
    },
  };
}

router.get("/", async (req, res, next) => {
  try {
    const { ownerId, area, estado } = req.query as Record<string, string | undefined>;
    if (area && !AREAS.includes(area as Area)) {
      return res.status(400).json({ error: "Área no válida." });
    }
    const proyectos = await prisma.project.findMany({
      where: {
        ...(ownerId ? { ownerId: Number(ownerId) } : {}),
        ...(area ? { areas: { has: area } } : {}),
        ...(estado ? { estado } : {}),
      },
      orderBy: [{ fechaInicio: "desc" }],
      ...selectProyecto(),
    });
    res.json(proyectos);
  } catch (err) {
    next(err);
  }
});

const crearProyectoSchema = z.object({
  nombre: z.string().min(1),
  objetivo: z.string().optional(),
  ownerId: z.number().int(),
  areas: z.array(z.enum(AREAS)).min(1),
  fechaInicio: z.coerce.date(),
  fechaFin: z.coerce.date().nullable().optional(),
  estado: z.enum(ESTADOS_PROYECTO).default("EN_PLAN"),
  pctAvance: z.number().int().min(0).max(100).default(0),
});

// Creación restringida a admins: asignar el owner de un proyecto es una decisión
// administrativa (a diferencia de una acción, que cualquier editor de área puede abrir).
router.post("/", requireRole("SUPERADMIN", "ADMIN"), async (req, res, next) => {
  try {
    const datos = crearProyectoSchema.parse(req.body);
    const owner = await prisma.user.findUnique({ where: { id: datos.ownerId } });
    if (!owner) return res.status(400).json({ error: "El usuario owner no existe." });

    const nuevo = await prisma.project.create({ data: datos, ...selectProyecto() });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR",
      entidad: "Project",
      entidadId: nuevo.id,
      valorNuevo: { nombre: datos.nombre, ownerId: datos.ownerId, areas: datos.areas, estado: datos.estado },
    });
    res.status(201).json(nuevo);
  } catch (err) {
    next(err);
  }
});

// ownerId no es editable aquí a propósito (igual que Action.area en Fase 5): reasignar
// el dueño de un proyecto es un caso raro y puede añadirse más adelante si hace falta.
const actualizarProyectoSchema = z.object({
  nombre: z.string().min(1).optional(),
  objetivo: z.string().nullable().optional(),
  areas: z.array(z.enum(AREAS)).min(1).optional(),
  fechaInicio: z.coerce.date().optional(),
  fechaFin: z.coerce.date().nullable().optional(),
  estado: z.enum(ESTADOS_PROYECTO).optional(),
  pctAvance: z.number().int().min(0).max(100).optional(),
});

router.put("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.project.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Proyecto no encontrado." });
    if (!puedeEditarProyecto(req.usuario!, existente.ownerId)) {
      return res.status(403).json({ error: "Solo el owner o un admin pueden editar este proyecto." });
    }

    const datos = actualizarProyectoSchema.parse(req.body);
    const actualizado = await prisma.project.update({ where: { id }, data: datos, ...selectProyecto() });

    const camposComparados = Object.fromEntries(Object.keys(datos).map((k) => [k, (existente as Record<string, unknown>)[k]]));
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "Project",
      entidadId: id,
      valorAnterior: camposComparados,
      valorNuevo: datos,
    });
    res.json(actualizado);
  } catch (err) {
    next(err);
  }
});

const crearHitoSchema = z.object({
  nombre: z.string().min(1),
  fecha: z.coerce.date(),
  estado: z.enum(ESTADOS_HITO).default("PENDIENTE"),
});

router.post("/:id/hitos", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const proyecto = await prisma.project.findUnique({ where: { id } });
    if (!proyecto) return res.status(404).json({ error: "Proyecto no encontrado." });
    if (!puedeEditarProyecto(req.usuario!, proyecto.ownerId)) {
      return res.status(403).json({ error: "Solo el owner o un admin pueden editar este proyecto." });
    }

    const datos = crearHitoSchema.parse(req.body);
    const nuevo = await prisma.projectMilestone.create({ data: { ...datos, projectId: id } });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "AGREGAR_HITO",
      entidad: "Project",
      entidadId: id,
      valorNuevo: { nombre: datos.nombre, fecha: datos.fecha, estado: datos.estado },
    });
    res.status(201).json(nuevo);
  } catch (err) {
    next(err);
  }
});

const actualizarHitoSchema = z.object({
  nombre: z.string().min(1).optional(),
  fecha: z.coerce.date().optional(),
  estado: z.enum(ESTADOS_HITO).optional(),
});

router.put("/:id/hitos/:hitoId", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const hitoId = Number(req.params.hitoId);
    const proyecto = await prisma.project.findUnique({ where: { id } });
    if (!proyecto) return res.status(404).json({ error: "Proyecto no encontrado." });
    if (!puedeEditarProyecto(req.usuario!, proyecto.ownerId)) {
      return res.status(403).json({ error: "Solo el owner o un admin pueden editar este proyecto." });
    }
    const hito = await prisma.projectMilestone.findUnique({ where: { id: hitoId } });
    if (!hito || hito.projectId !== id) return res.status(404).json({ error: "Hito no encontrado." });

    const datos = actualizarHitoSchema.parse(req.body);
    const actualizado = await prisma.projectMilestone.update({ where: { id: hitoId }, data: datos });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR_HITO",
      entidad: "Project",
      entidadId: id,
      valorAnterior: { nombre: hito.nombre, fecha: hito.fecha, estado: hito.estado },
      valorNuevo: datos,
    });
    res.json(actualizado);
  } catch (err) {
    next(err);
  }
});

const crearBitacoraSchema = z.object({
  avance: z.string().min(1),
  riesgos: z.string().optional(),
  proximosPasos: z.string().optional(),
});

router.post("/:id/bitacora", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const proyecto = await prisma.project.findUnique({ where: { id } });
    if (!proyecto) return res.status(404).json({ error: "Proyecto no encontrado." });
    if (!puedeEditarProyecto(req.usuario!, proyecto.ownerId)) {
      return res.status(403).json({ error: "Solo el owner o un admin pueden editar este proyecto." });
    }

    const datos = crearBitacoraSchema.parse(req.body);
    const nuevo = await prisma.projectLog.create({
      data: { ...datos, projectId: id, autorUserId: req.usuario!.id, autorNombre: req.usuario!.nombre },
    });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "AGREGAR_BITACORA",
      entidad: "Project",
      entidadId: id,
      valorNuevo: { avance: datos.avance },
    });
    res.status(201).json(nuevo);
  } catch (err) {
    next(err);
  }
});

export default router;
