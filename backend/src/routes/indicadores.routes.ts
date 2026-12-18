import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { registrarAuditoria } from "../utils/auditoria";
import { puedeEditarArea, requireRole } from "../middleware/auth";
import { AREAS, DIRECCIONES_INDICADOR, type Area } from "../utils/constants";

// Lectura abierta a cualquier usuario con acceso a Fukutsu (ver sección 4 del prompt:
// "Lector: solo ve"); creación/edición del catálogo solo admins; edición de valores
// mensuales solo admins o el EDITOR del área de ese indicador (puedeEditarArea).
const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const area = typeof req.query.area === "string" ? req.query.area : undefined;
    const incluirInactivos = req.query.incluirInactivos === "true";
    const indicadores = await prisma.indicator.findMany({
      where: { ...(area ? { areas: { has: area } } : {}), ...(incluirInactivos ? {} : { activo: true }) },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
    });
    res.json(indicadores);
  } catch (err) {
    next(err);
  }
});

// Primer mes con datos históricos (ver sección 6 del prompt) — los tableros y gráficos de
// tendencia siempre arrancan en enero 2025, sin importar cuándo se creó el indicador.
const ANIO_INICIO_HISTORICO = 2025;
const MES_INICIO_HISTORICO = 1;

// Registradas antes de "/:id" a propósito: Express matchea por orden y ":id" también
// capturaría el literal "valores" si estas rutas fueran declaradas después.
// Sin "area" devuelve el catálogo completo (todas las áreas activas) — lo usa el
// Dashboard general (sección 3 del prompt) para consolidar KPIs de todas las áreas en
// una sola llamada, en vez de una por área.
router.get("/valores", async (req, res, next) => {
  try {
    const area = req.query.area as string | undefined;
    if (area && !AREAS.includes(area as Area)) {
      return res.status(400).json({ error: "Área no válida." });
    }

    const indicadores = await prisma.indicator.findMany({
      where: { ...(area ? { areas: { has: area } } : {}), activo: true },
      orderBy: [{ orden: "asc" }, { nombre: "asc" }],
    });

    const valores = await prisma.indicatorValue.findMany({
      where: {
        indicatorId: { in: indicadores.map((i) => i.id) },
        OR: [{ anio: { gt: ANIO_INICIO_HISTORICO } }, { anio: ANIO_INICIO_HISTORICO, mes: { gte: MES_INICIO_HISTORICO } }],
      },
      orderBy: [{ anio: "asc" }, { mes: "asc" }],
    });

    res.json({ indicadores, valores });
  } catch (err) {
    next(err);
  }
});

// Responsable(s) de cada área para el Dashboard general: los usuarios (activos) que
// tienen asignado el rol de EDITOR de esa área (UserAreaRole) — abierto a cualquier
// usuario de Fukutsu, igual que /valores, porque es solo lectura de nombres, no de
// datos administrativos sensibles (a diferencia de /api/usuarios, que sí es admin-only).
router.get("/responsables", async (_req, res, next) => {
  try {
    const roles = await prisma.userAreaRole.findMany({
      where: { user: { activo: true } },
      include: { user: { select: { nombre: true } } },
    });

    const responsablesPorArea: Record<string, string[]> = {};
    for (const a of AREAS) responsablesPorArea[a] = [];
    for (const r of roles) {
      if (responsablesPorArea[r.area]) responsablesPorArea[r.area].push(r.user.nombre);
    }
    for (const a of AREAS) responsablesPorArea[a].sort((x, y) => x.localeCompare(y));

    res.json(responsablesPorArea);
  } catch (err) {
    next(err);
  }
});

const upsertValorSchema = z.object({
  indicatorId: z.number().int(),
  anio: z.number().int().min(ANIO_INICIO_HISTORICO),
  mes: z.number().int().min(1).max(12),
  real: z.number().nullable().optional(),
  meta: z.number().nullable().optional(),
});

router.put("/valores", async (req, res, next) => {
  try {
    const datos = upsertValorSchema.parse(req.body);
    const indicador = await prisma.indicator.findUnique({ where: { id: datos.indicatorId } });
    if (!indicador) return res.status(404).json({ error: "Indicador no encontrado." });

    // Un indicador compartido entre varias áreas se puede actualizar desde cualquiera de ellas.
    if (!indicador.areas.some((a) => puedeEditarArea(req.usuario!, a as Area))) {
      return res.status(403).json({ error: "No tiene permisos para editar esta área." });
    }

    const anterior = await prisma.indicatorValue.findUnique({
      where: { indicatorId_anio_mes: { indicatorId: datos.indicatorId, anio: datos.anio, mes: datos.mes } },
    });

    const actualizado = await prisma.indicatorValue.upsert({
      where: { indicatorId_anio_mes: { indicatorId: datos.indicatorId, anio: datos.anio, mes: datos.mes } },
      create: {
        indicatorId: datos.indicatorId,
        anio: datos.anio,
        mes: datos.mes,
        real: datos.real ?? null,
        meta: datos.meta ?? null,
        actualizadoPorId: req.usuario!.id,
      },
      update: {
        real: datos.real ?? null,
        meta: datos.meta ?? null,
        actualizadoPorId: req.usuario!.id,
      },
    });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "IndicatorValue",
      entidadId: actualizado.id,
      valorAnterior: anterior ? { real: anterior.real, meta: anterior.meta } : undefined,
      valorNuevo: { real: actualizado.real, meta: actualizado.meta, indicatorId: datos.indicatorId, anio: datos.anio, mes: datos.mes },
    });

    res.json(actualizado);
  } catch (err) {
    next(err);
  }
});

const crearIndicadorSchema = z.object({
  nombre: z.string().min(1),
  areas: z.array(z.enum(AREAS)).min(1),
  unidad: z.string().min(1),
  direccion: z.enum(DIRECCIONES_INDICADOR).default("MAS_ALTO_MEJOR"),
  metaDefecto: z.number().optional(),
  umbralVerde: z.number().default(100),
  umbralAmarillo: z.number().default(90),
  orden: z.number().int().default(0),
});

// Catálogo de indicadores: solo admins (a diferencia de lectura y de ingreso de valores,
// que están abiertos a cualquier usuario de Fukutsu según su rol/área).
router.post("/", requireRole("SUPERADMIN", "ADMIN"), async (req, res, next) => {
  try {
    const datos = crearIndicadorSchema.parse(req.body);
    const nuevo = await prisma.indicator.create({ data: datos });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR",
      entidad: "Indicator",
      entidadId: nuevo.id,
      valorNuevo: datos,
    });

    res.status(201).json(nuevo);
  } catch (err) {
    next(err);
  }
});

const actualizarIndicadorSchema = z.object({
  nombre: z.string().min(1).optional(),
  areas: z.array(z.enum(AREAS)).min(1).optional(),
  unidad: z.string().min(1).optional(),
  direccion: z.enum(DIRECCIONES_INDICADOR).optional(),
  metaDefecto: z.number().nullable().optional(),
  umbralVerde: z.number().optional(),
  umbralAmarillo: z.number().optional(),
  orden: z.number().int().optional(),
  activo: z.boolean().optional(),
});

router.put("/:id", requireRole("SUPERADMIN", "ADMIN"), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.indicator.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Indicador no encontrado." });

    const datos = actualizarIndicadorSchema.parse(req.body);
    const actualizado = await prisma.indicator.update({ where: { id }, data: datos });

    // Solo los campos que realmente pudieron cambiar (no toda la fila: createdAt/updatedAt
    // son Date, no serializables tal cual en el Json de AuditLog).
    const camposComparados = Object.fromEntries(Object.keys(datos).map((k) => [k, (existente as Record<string, unknown>)[k]]));

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "Indicator",
      entidadId: id,
      valorAnterior: camposComparados,
      valorNuevo: datos,
    });

    res.json(actualizado);
  } catch (err) {
    next(err);
  }
});

const metaAnualSchema = z.object({
  anio: z.number().int().min(ANIO_INICIO_HISTORICO),
  meta: z.number(),
});

// Muchas metas son el mismo valor los 12 meses del año (ver catálogo inicial sugerido) —
// en vez de obligar a entrar mes por mes en "Ingreso de datos", esto escribe el mismo
// `meta` en los 12 IndicatorValue de ese año de una sola vez, sin tocar `real`. Mismo
// permiso que PUT /valores (admins o el EDITOR de cualquiera de las áreas del indicador),
// porque esto se usa tanto desde Catálogo de indicadores como desde "Ingreso de datos".
router.put("/:id/meta-anual", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const indicador = await prisma.indicator.findUnique({ where: { id } });
    if (!indicador) return res.status(404).json({ error: "Indicador no encontrado." });

    if (!indicador.areas.some((a) => puedeEditarArea(req.usuario!, a as Area))) {
      return res.status(403).json({ error: "No tiene permisos para editar esta área." });
    }

    const { anio, meta } = metaAnualSchema.parse(req.body);

    for (let mes = 1; mes <= 12; mes++) {
      await prisma.indicatorValue.upsert({
        where: { indicatorId_anio_mes: { indicatorId: id, anio, mes } },
        create: { indicatorId: id, anio, mes, real: null, meta, actualizadoPorId: req.usuario!.id },
        update: { meta, actualizadoPorId: req.usuario!.id },
      });
    }

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR_META_ANUAL",
      entidad: "Indicator",
      entidadId: id,
      valorNuevo: { anio, meta },
    });

    res.json({ ok: true, anio, meta });
  } catch (err) {
    next(err);
  }
});

export default router;
