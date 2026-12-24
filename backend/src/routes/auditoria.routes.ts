import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";

// Consulta del registro de auditoría (tabla AuditLog, que ya alimentan las rutas de
// usuarios, indicadores, acciones y proyectos vía registrarAuditoria). Solo lectura y solo
// SUPERADMIN — el permiso se aplica en server.ts al montar el router.
const router = Router();

const filtrosSchema = z.object({
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
  actorUserId: z.coerce.number().int().optional(),
  entidad: z.string().max(50).optional(),
  accion: z.string().max(50).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(10).max(200).default(50),
});

// Para mostrar "sobre qué" fue el cambio (el log solo guarda entidad + id): se resuelve el
// nombre actual de cada registro afectado en una consulta por tipo de entidad, no una por
// fila. Si el registro ya no existe (p. ej. una acción eliminada), queda sin nombre y el
// frontend usa lo que haya en valorAnterior/valorNuevo.
async function resolverNombres(logs: { entidad: string; entidadId: number | null }[]) {
  const ids = (entidad: string) => [...new Set(logs.filter((l) => l.entidad === entidad && l.entidadId !== null).map((l) => l.entidadId!))];
  const [acciones, indicadores, proyectos, usuarios, valores, riesgos, areasCat] = await Promise.all([
    prisma.action.findMany({ where: { id: { in: ids("Action") } }, select: { id: true, titulo: true } }),
    prisma.indicator.findMany({ where: { id: { in: ids("Indicator") } }, select: { id: true, nombre: true } }),
    prisma.project.findMany({ where: { id: { in: ids("Project") } }, select: { id: true, nombre: true } }),
    prisma.user.findMany({
      where: { id: { in: [...ids("Usuario"), ...ids("AppAccess"), ...ids("UserAreaRole")] } },
      select: { id: true, nombre: true },
    }),
    prisma.indicatorValue.findMany({
      where: { id: { in: ids("IndicatorValue") } },
      select: { id: true, anio: true, mes: true, indicator: { select: { nombre: true } } },
    }),
    prisma.risk.findMany({ where: { id: { in: ids("Risk") } }, select: { id: true, titulo: true } }),
    prisma.areaCatalogo.findMany({ where: { id: { in: ids("AreaCatalogo") } }, select: { id: true, nombre: true } }),
  ]);
  const nombres = new Map<string, string>();
  acciones.forEach((a) => nombres.set(`Action:${a.id}`, a.titulo));
  indicadores.forEach((i) => nombres.set(`Indicator:${i.id}`, i.nombre));
  proyectos.forEach((p) => nombres.set(`Project:${p.id}`, p.nombre));
  usuarios.forEach((u) => ["Usuario", "AppAccess", "UserAreaRole"].forEach((e) => nombres.set(`${e}:${u.id}`, u.nombre)));
  valores.forEach((v) => nombres.set(`IndicatorValue:${v.id}`, `${v.indicator.nombre} (${String(v.mes).padStart(2, "0")}/${v.anio})`));
  riesgos.forEach((r) => nombres.set(`Risk:${r.id}`, r.titulo));
  areasCat.forEach((a) => nombres.set(`AreaCatalogo:${a.id}`, a.nombre));
  return nombres;
}

router.get("/", async (req, res, next) => {
  try {
    const f = filtrosSchema.parse(req.query);
    // desde (inclusivo) / hasta (exclusivo) llegan como instantes ISO: el frontend los arma
    // con la medianoche local del usuario, para que "hasta el 23" incluya todo el 23 en su
    // zona horaria y no se corte a las 19:00 por la diferencia con UTC.
    const hasta = f.hasta;
    const where = {
      ...(f.desde || hasta ? { fecha: { ...(f.desde ? { gte: f.desde } : {}), ...(hasta ? { lt: hasta } : {}) } } : {}),
      ...(f.actorUserId ? { actorUserId: f.actorUserId } : {}),
      ...(f.entidad ? { entidad: f.entidad } : {}),
      ...(f.accion ? { accion: f.accion } : {}),
    };

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        orderBy: { fecha: "desc" },
        skip: (f.pagina - 1) * f.porPagina,
        take: f.porPagina,
      }),
    ]);
    const nombres = await resolverNombres(logs);

    res.json({
      total,
      pagina: f.pagina,
      porPagina: f.porPagina,
      registros: logs.map((l) => ({
        ...l,
        entidadNombre: l.entidadId !== null ? (nombres.get(`${l.entidad}:${l.entidadId}`) ?? null) : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// Valores disponibles para los filtros (quién, qué tipo de registro, qué acción), sacados
// del propio log para que siempre coincidan con lo que hay registrado.
router.get("/filtros", async (_req, res, next) => {
  try {
    const [actores, entidades, acciones] = await Promise.all([
      prisma.auditLog.findMany({ distinct: ["actorUserId"], select: { actorUserId: true, actorNombre: true }, orderBy: { actorNombre: "asc" } }),
      prisma.auditLog.findMany({ distinct: ["entidad"], select: { entidad: true }, orderBy: { entidad: "asc" } }),
      prisma.auditLog.findMany({ distinct: ["accion"], select: { accion: true }, orderBy: { accion: "asc" } }),
    ]);
    res.json({
      actores: actores.filter((a) => a.actorUserId !== null).map((a) => ({ id: a.actorUserId!, nombre: a.actorNombre })),
      entidades: entidades.map((e) => e.entidad),
      acciones: acciones.map((a) => a.accion),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
