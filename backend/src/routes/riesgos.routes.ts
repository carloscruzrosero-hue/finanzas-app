import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { registrarAuditoria } from "../utils/auditoria";
import { puedeEditarArea } from "../middleware/auth";
import { AREAS, ESTADOS_ACCION_ABIERTOS, ESTADOS_RIESGO, IMPACTOS_RIESGO, PROBABILIDADES_RIESGO, TIPOS_RIESGO, type Area } from "../utils/constants";

// Riesgos y hallazgos de auditoría por equipo (pestaña "Riesgos / Auditoría" de cada área). Misma regla de permisos que las
// acciones: todos los de Fukutsu leen, edita quien puede editar el área dueña del riesgo.
// Un riesgo se mitiga con acciones pendientes ya creadas, de cualquier equipo.
const router = Router();

const PESO = { BAJA: 1, MEDIA: 2, ALTA: 3, BAJO: 1, MEDIO: 2, ALTO: 3 } as const;

// Nivel = probabilidad × impacto (1..9): 1-2 bajo, 3-4 medio, 6-9 alto.
function nivelRiesgo(probabilidad: string, impacto: string): "BAJO" | "MEDIO" | "ALTO" {
  const p = PESO[probabilidad as keyof typeof PESO] ?? 2;
  const i = PESO[impacto as keyof typeof PESO] ?? 2;
  const score = p * i;
  return score >= 6 ? "ALTO" : score >= 3 ? "MEDIO" : "BAJO";
}

const includeRiesgo = {
  areaRelacionada: { select: { id: true, nombre: true } },
  acciones: {
    include: {
      action: { select: { id: true, titulo: true, area: true, estado: true, responsable: true, fechaCompromiso: true, pctAvance: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
};

type RiesgoConRelaciones = NonNullable<Awaited<ReturnType<typeof buscarRiesgo>>>;

function buscarRiesgo(id: number) {
  return prisma.risk.findUnique({ where: { id }, include: includeRiesgo });
}

function serializar(r: RiesgoConRelaciones) {
  const { acciones, ...resto } = r;
  return {
    ...resto,
    nivel: nivelRiesgo(r.probabilidad, r.impacto),
    acciones: acciones.map(({ action }) => ({
      ...action,
      vencida:
        action.fechaCompromiso !== null &&
        ESTADOS_ACCION_ABIERTOS.includes(action.estado as (typeof ESTADOS_ACCION_ABIERTOS)[number]) &&
        action.fechaCompromiso.getTime() < Date.now(),
    })),
  };
}

router.get("/", async (req, res, next) => {
  try {
    const { area } = req.query as Record<string, string | undefined>;
    if (area && !AREAS.includes(area as Area)) return res.status(400).json({ error: "Área no válida." });
    const riesgos = await prisma.risk.findMany({
      where: area ? { area } : {},
      include: includeRiesgo,
      orderBy: [{ fechaIdentificacion: "desc" }],
    });
    res.json(riesgos.map(serializar));
  } catch (err) {
    next(err);
  }
});

const baseSchema = z.object({
  tipo: z.enum(TIPOS_RIESGO).optional(), // al crear sin tipo, la base usa RIESGO
  titulo: z.string().trim().min(1).max(200),
  descripcion: z.string().max(2000).nullable().optional(),
  areaRelacionadaId: z.number().int().nullable().optional(),
  probabilidad: z.enum(PROBABILIDADES_RIESGO),
  impacto: z.enum(IMPACTOS_RIESGO),
  estado: z.enum(ESTADOS_RIESGO),
  responsable: z.string().trim().min(1).max(120),
  fechaIdentificacion: z.coerce.date().optional(),
  accionIds: z.array(z.number().int()).max(50).default([]),
});
const crearSchema = baseSchema.extend({ area: z.enum(AREAS) });
const actualizarSchema = baseSchema.partial().extend({ accionIds: z.array(z.number().int()).max(50).optional() });

async function validarReferencias(areaRelacionadaId: number | null | undefined, accionIds: number[] | undefined) {
  if (areaRelacionadaId) {
    const area = await prisma.areaCatalogo.findUnique({ where: { id: areaRelacionadaId } });
    if (!area) return "El área relacionada no existe.";
  }
  if (accionIds && accionIds.length > 0) {
    const unicos = [...new Set(accionIds)];
    const encontradas = await prisma.action.count({ where: { id: { in: unicos } } });
    if (encontradas !== unicos.length) return "Alguna de las acciones vinculadas no existe.";
  }
  return null;
}

router.post("/", async (req, res, next) => {
  try {
    const { accionIds, ...datos } = crearSchema.parse(req.body);
    if (!puedeEditarArea(req.usuario!, datos.area)) {
      return res.status(403).json({ error: "No tiene permisos para crear riesgos en esta área." });
    }
    const error = await validarReferencias(datos.areaRelacionadaId, accionIds);
    if (error) return res.status(400).json({ error });

    const nuevo = await prisma.risk.create({
      data: {
        ...datos,
        fechaCierre: datos.estado === "CERRADO" ? new Date() : null,
        acciones: { create: [...new Set(accionIds)].map((actionId) => ({ actionId })) },
      },
      include: includeRiesgo,
    });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR",
      entidad: "Risk",
      entidadId: nuevo.id,
      valorNuevo: { tipo: nuevo.tipo, titulo: nuevo.titulo, area: nuevo.area, estado: nuevo.estado, probabilidad: nuevo.probabilidad, impacto: nuevo.impacto, accionIds },
    });
    res.status(201).json(serializar(nuevo));
  } catch (err) {
    next(err);
  }
});

router.put("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await buscarRiesgo(id);
    if (!existente) return res.status(404).json({ error: "Riesgo no encontrado." });
    if (!puedeEditarArea(req.usuario!, existente.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para editar riesgos de esta área." });
    }
    const { accionIds, ...datos } = actualizarSchema.parse(req.body);
    const error = await validarReferencias(datos.areaRelacionadaId, accionIds);
    if (error) return res.status(400).json({ error });

    // fechaCierre se fija al pasar a CERRADO y se limpia al reabrir.
    let fechaCierre: Date | null | undefined;
    if (datos.estado && datos.estado !== existente.estado) fechaCierre = datos.estado === "CERRADO" ? new Date() : null;

    const actualizado = await prisma.$transaction(async (tx) => {
      if (accionIds) {
        await tx.riskAction.deleteMany({ where: { riskId: id } });
        await tx.riskAction.createMany({ data: [...new Set(accionIds)].map((actionId) => ({ riskId: id, actionId })) });
      }
      return tx.risk.update({
        where: { id },
        data: { ...datos, ...(fechaCierre !== undefined ? { fechaCierre } : {}) },
        include: includeRiesgo,
      });
    });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "Risk",
      entidadId: id,
      valorAnterior: {
        tipo: existente.tipo,
        titulo: existente.titulo,
        estado: existente.estado,
        probabilidad: existente.probabilidad,
        impacto: existente.impacto,
        responsable: existente.responsable,
        accionIds: existente.acciones.map((a) => a.actionId),
      },
      valorNuevo: {
        tipo: actualizado.tipo,
        titulo: actualizado.titulo,
        estado: actualizado.estado,
        probabilidad: actualizado.probabilidad,
        impacto: actualizado.impacto,
        responsable: actualizado.responsable,
        accionIds: actualizado.acciones.map((a) => a.actionId),
      },
    });
    res.json(serializar(actualizado));
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await buscarRiesgo(id);
    if (!existente) return res.status(404).json({ error: "Riesgo no encontrado." });
    if (!puedeEditarArea(req.usuario!, existente.area as Area)) {
      return res.status(403).json({ error: "No tiene permisos para eliminar riesgos de esta área." });
    }
    await prisma.risk.delete({ where: { id } });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ELIMINAR",
      entidad: "Risk",
      entidadId: id,
      valorAnterior: { tipo: existente.tipo, titulo: existente.titulo, area: existente.area, estado: existente.estado, acciones: existente.acciones.length },
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

export default router;
