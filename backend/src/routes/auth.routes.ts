import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { compararPassword, firmarToken, hashPassword, TokenPayload } from "../utils/auth";
import { requireAuth } from "../middleware/auth";
import { APPS, type App, type Area, type RolUsuario } from "../utils/constants";

const router = Router();

// Tras este número de intentos fallidos seguidos, la cuenta se bloquea temporalmente
// (ver MINUTOS_BLOQUEO) — mitiga fuerza bruta sin depender de un servicio externo.
const INTENTOS_MAXIMOS = 5;
const MINUTOS_BLOQUEO = 15;

function payloadUsuario(
  usuario: { id: number; nombre: string; email: string; rol: string; debeCambiarPassword: boolean },
  apps: App[],
  areas: Area[]
): TokenPayload {
  return {
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email,
    rol: usuario.rol as RolUsuario,
    apps,
    areas,
    debeCambiarPassword: usuario.debeCambiarPassword,
  };
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  app: z.enum(APPS),
});

router.post("/login", async (req, res, next) => {
  try {
    const { email, password, app } = loginSchema.parse(req.body);

    const usuario = await prisma.user.findUnique({ where: { email }, include: { accesos: true, areasRoles: true } });
    if (!usuario || !usuario.activo) {
      return res.status(401).json({ error: "Credenciales inválidas." });
    }

    if (usuario.bloqueadoHasta && usuario.bloqueadoHasta.getTime() > Date.now()) {
      return res.status(403).json({ error: "Cuenta bloqueada temporalmente por demasiados intentos fallidos. Intente más tarde." });
    }

    const passwordValida = await compararPassword(password, usuario.passwordHash);
    if (!passwordValida) {
      const intentos = usuario.intentosFallidos + 1;
      const bloqueado = intentos >= INTENTOS_MAXIMOS;
      await prisma.user.update({
        where: { id: usuario.id },
        data: {
          intentosFallidos: bloqueado ? 0 : intentos,
          bloqueadoHasta: bloqueado ? new Date(Date.now() + MINUTOS_BLOQUEO * 60 * 1000) : null,
        },
      });
      return res.status(401).json({ error: "Credenciales inválidas." });
    }

    const apps = usuario.accesos.map((a) => a.app as App);
    // Bondía (finanzas personales) es exclusiva de SUPERADMIN: aunque un usuario tenga el
    // acceso concedido de antes de esta regla, no puede entrar si no tiene ese rol.
    if (!apps.includes(app) || (app === "BONDIA" && usuario.rol !== "SUPERADMIN")) {
      return res.status(403).json({ error: "No tiene acceso a esta aplicación." });
    }

    if (usuario.intentosFallidos > 0 || usuario.bloqueadoHasta) {
      await prisma.user.update({ where: { id: usuario.id }, data: { intentosFallidos: 0, bloqueadoHasta: null } });
    }

    const areas = usuario.areasRoles.map((a) => a.area as Area);
    const token = firmarToken(payloadUsuario(usuario, apps, areas));
    res.json({ token, usuario: payloadUsuario(usuario, apps, areas) });
  } catch (err) {
    next(err);
  }
});

const cambiarPasswordSchema = z.object({
  passwordActual: z.string().min(1),
  passwordNueva: z.string().min(8, "La nueva contraseña debe tener al menos 8 caracteres."),
});

router.post("/change-password", requireAuth, async (req, res, next) => {
  try {
    const { passwordActual, passwordNueva } = cambiarPasswordSchema.parse(req.body);

    const usuario = await prisma.user.findUnique({
      where: { id: req.usuario!.id },
      include: { accesos: true, areasRoles: true },
    });
    if (!usuario) return res.status(404).json({ error: "Usuario no encontrado." });

    const passwordValida = await compararPassword(passwordActual, usuario.passwordHash);
    if (!passwordValida) return res.status(401).json({ error: "La contraseña actual no es correcta." });

    const passwordHash = await hashPassword(passwordNueva);
    const actualizado = await prisma.user.update({
      where: { id: usuario.id },
      data: { passwordHash, debeCambiarPassword: false },
    });

    const apps = usuario.accesos.map((a) => a.app as App);
    const areas = usuario.areasRoles.map((a) => a.area as Area);
    const token = firmarToken(payloadUsuario(actualizado, apps, areas));
    res.json({ token, usuario: payloadUsuario(actualizado, apps, areas) });
  } catch (err) {
    next(err);
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ usuario: req.usuario });
});

export default router;
