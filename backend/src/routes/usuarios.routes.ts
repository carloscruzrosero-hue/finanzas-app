import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { hashPassword } from "../utils/auth";
import { registrarAuditoria } from "../utils/auditoria";
import { APPS, AREAS, ROLES_USUARIO, type App, type RolUsuario } from "../utils/constants";

// Todo este router requiere SUPERADMIN o ADMIN — se monta así en server.ts (no por ruta
// individual, ya que no hay ningún endpoint acá que un EDITOR o LECTOR deba ver).
const router = Router();

function selectUsuario() {
  return {
    id: true,
    nombre: true,
    email: true,
    rol: true,
    activo: true,
    debeCambiarPassword: true,
    createdAt: true,
    accesos: { select: { app: true } },
    areasRoles: { select: { area: true } },
  } as const;
}

// ADMIN no puede tocar a un SUPERADMIN (ni asignar el rol SUPERADMIN) — solo otro
// SUPERADMIN puede. Centralizado acá porque aplica a actualizar, (des)activar, resetear
// password y cambiar accesos/áreas.
function puedeOperarSobre(actor: RolUsuario, targetRolActual: RolUsuario, nuevoRol?: RolUsuario): boolean {
  if (actor === "SUPERADMIN") return true;
  if (actor !== "ADMIN") return false;
  if (targetRolActual === "SUPERADMIN") return false;
  if (nuevoRol === "SUPERADMIN") return false;
  return true;
}

// Bondía guarda finanzas personales (sin separación por usuario), así que su acceso queda
// reservado a usuarios SUPERADMIN y solo un SUPERADMIN lo puede otorgar. Un ADMIN de
// Fukutsu no puede dárselo a nadie, ni a sí mismo. Devuelve el mensaje de error, o null.
function validarAccesoBondia(actorRol: RolUsuario, rolDestino: RolUsuario, apps: readonly string[]): string | null {
  if (!apps.includes("BONDIA")) return null;
  if (actorRol !== "SUPERADMIN") return "Solo el superadministrador puede otorgar acceso a Bondía.";
  if (rolDestino !== "SUPERADMIN") return "El acceso a Bondía es exclusivo para usuarios superadministradores.";
  return null;
}

router.get("/", async (_req, res, next) => {
  try {
    const usuarios = await prisma.user.findMany({ orderBy: { nombre: "asc" }, select: selectUsuario() });
    res.json(usuarios);
  } catch (err) {
    next(err);
  }
});

const crearUsuarioSchema = z.object({
  nombre: z.string().min(1),
  email: z.string().email(),
  passwordTemporal: z.string().min(8, "La contraseña temporal debe tener al menos 8 caracteres."),
  rol: z.enum(ROLES_USUARIO).default("LECTOR"),
  apps: z.array(z.enum(APPS)).default([]),
  areas: z.array(z.enum(AREAS)).default([]),
});

router.post("/", async (req, res, next) => {
  try {
    const datos = crearUsuarioSchema.parse(req.body);
    if (datos.rol === "SUPERADMIN" && req.usuario!.rol !== "SUPERADMIN") {
      return res.status(403).json({ error: "Solo un superadmin puede crear otro superadmin." });
    }
    const errorBondia = validarAccesoBondia(req.usuario!.rol, datos.rol, datos.apps);
    if (errorBondia) return res.status(403).json({ error: errorBondia });

    const passwordHash = await hashPassword(datos.passwordTemporal);
    const nuevo = await prisma.user.create({
      data: {
        nombre: datos.nombre,
        email: datos.email,
        passwordHash,
        rol: datos.rol,
        debeCambiarPassword: true,
        accesos: { create: datos.apps.map((app) => ({ app })) },
        areasRoles: { create: datos.areas.map((area) => ({ area })) },
      },
      select: selectUsuario(),
    });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR",
      entidad: "Usuario",
      entidadId: nuevo.id,
      valorNuevo: { nombre: nuevo.nombre, email: nuevo.email, rol: nuevo.rol, apps: datos.apps, areas: datos.areas },
    });

    res.status(201).json(nuevo);
  } catch (err: any) {
    if (err.code === "P2002") return res.status(409).json({ error: "Ya existe un usuario con ese correo." });
    next(err);
  }
});

const actualizarUsuarioSchema = z.object({
  nombre: z.string().min(1).optional(),
  rol: z.enum(ROLES_USUARIO).optional(),
  activo: z.boolean().optional(),
});

router.put("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.user.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Usuario no encontrado." });

    const datos = actualizarUsuarioSchema.parse(req.body);
    if (!puedeOperarSobre(req.usuario!.rol, existente.rol as RolUsuario, datos.rol as RolUsuario | undefined)) {
      return res.status(403).json({ error: "No tiene permisos para modificar a este usuario." });
    }

    // Si deja de ser SUPERADMIN, pierde también el acceso a Bondía (exclusivo de ese rol).
    const pierdeBondia = datos.rol !== undefined && datos.rol !== "SUPERADMIN";
    const actualizado = await prisma.$transaction(async (tx) => {
      if (pierdeBondia) await tx.appAccess.deleteMany({ where: { userId: id, app: "BONDIA" } });
      return tx.user.update({ where: { id }, data: datos, select: selectUsuario() });
    });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "Usuario",
      entidadId: id,
      valorAnterior: { nombre: existente.nombre, rol: existente.rol, activo: existente.activo },
      valorNuevo: datos,
    });

    res.json(actualizado);
  } catch (err) {
    next(err);
  }
});

const accesosSchema = z.object({ apps: z.array(z.enum(APPS)) });

router.put("/:id/accesos", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.user.findUnique({ where: { id }, include: { accesos: true } });
    if (!existente) return res.status(404).json({ error: "Usuario no encontrado." });
    if (!puedeOperarSobre(req.usuario!.rol, existente.rol as RolUsuario)) {
      return res.status(403).json({ error: "No tiene permisos para modificar a este usuario." });
    }

    const datosAccesos = accesosSchema.parse(req.body);
    const anteriores = existente.accesos.map((a) => a.app);
    // Agregar Bondía se valida; quitarlo siempre está permitido. A un usuario que no es
    // SUPERADMIN y lo tenía de antes de esta regla se le quita al guardar sus accesos.
    if (!anteriores.includes("BONDIA")) {
      const errorBondia = validarAccesoBondia(req.usuario!.rol, existente.rol as RolUsuario, datosAccesos.apps);
      if (errorBondia) return res.status(403).json({ error: errorBondia });
    }
    const apps = existente.rol === "SUPERADMIN" ? datosAccesos.apps : datosAccesos.apps.filter((a) => a !== "BONDIA");

    await prisma.$transaction([
      prisma.appAccess.deleteMany({ where: { userId: id } }),
      prisma.appAccess.createMany({ data: apps.map((app) => ({ userId: id, app })) }),
    ]);

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "AppAccess",
      entidadId: id,
      valorAnterior: { apps: anteriores },
      valorNuevo: { apps },
    });

    res.json({ apps });
  } catch (err) {
    next(err);
  }
});

const areasSchema = z.object({ areas: z.array(z.enum(AREAS)) });

router.put("/:id/areas", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.user.findUnique({ where: { id }, include: { areasRoles: true } });
    if (!existente) return res.status(404).json({ error: "Usuario no encontrado." });
    if (!puedeOperarSobre(req.usuario!.rol, existente.rol as RolUsuario)) {
      return res.status(403).json({ error: "No tiene permisos para modificar a este usuario." });
    }

    const { areas } = areasSchema.parse(req.body);
    const anteriores = existente.areasRoles.map((a) => a.area);

    await prisma.$transaction([
      prisma.userAreaRole.deleteMany({ where: { userId: id } }),
      prisma.userAreaRole.createMany({ data: areas.map((area) => ({ userId: id, area })) }),
    ]);

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "UserAreaRole",
      entidadId: id,
      valorAnterior: { areas: anteriores },
      valorNuevo: { areas },
    });

    res.json({ areas });
  } catch (err) {
    next(err);
  }
});

const resetearPasswordSchema = z.object({
  passwordTemporal: z.string().min(8, "La contraseña temporal debe tener al menos 8 caracteres."),
});

router.post("/:id/resetear-password", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existente = await prisma.user.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Usuario no encontrado." });
    if (!puedeOperarSobre(req.usuario!.rol, existente.rol as RolUsuario)) {
      return res.status(403).json({ error: "No tiene permisos para modificar a este usuario." });
    }

    const { passwordTemporal } = resetearPasswordSchema.parse(req.body);
    const passwordHash = await hashPassword(passwordTemporal);
    await prisma.user.update({ where: { id }, data: { passwordHash, debeCambiarPassword: true } });

    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "RESETEAR_PASSWORD",
      entidad: "Usuario",
      entidadId: id,
    });

    res.json({ mensaje: "Contraseña temporal asignada. El usuario deberá cambiarla en su próximo ingreso." });
  } catch (err) {
    next(err);
  }
});

// Sin filtros devuelve los últimos 100 cambios globales (vista general en Administración);
// con entidad/entidadId filtra el historial de un recurso puntual (sección 4 del prompt:
// "debe poder verse un historial por indicador" — aplica igual a Action/Project).
router.get("/auditoria", async (req, res, next) => {
  try {
    const { entidad, entidadId } = req.query as Record<string, string | undefined>;
    const registros = await prisma.auditLog.findMany({
      where: {
        ...(entidad ? { entidad } : {}),
        ...(entidadId ? { entidadId: Number(entidadId) } : {}),
      },
      orderBy: { fecha: "desc" },
      take: 100,
    });
    res.json(registros);
  } catch (err) {
    next(err);
  }
});

export default router;
