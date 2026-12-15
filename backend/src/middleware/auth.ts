import { Request, Response, NextFunction } from "express";
import { verificarToken, TokenPayload } from "../utils/auth";
import type { App, Area, RolUsuario } from "../utils/constants";

declare global {
  namespace Express {
    interface Request {
      usuario?: TokenPayload;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "No autenticado. Token requerido." });
  }
  const token = header.substring(7);
  try {
    req.usuario = verificarToken(token);
    next();
  } catch {
    return res.status(401).json({ error: "Token inválido o expirado." });
  }
}

// Bloquea todo excepto /api/auth/* mientras el usuario tenga pendiente el cambio de
// contraseña obligatorio del primer ingreso — se valida en el backend (no solo en el
// frontend) para que no sea posible saltárselo llamando la API directamente.
export function requireSinCambioPendiente(req: Request, res: Response, next: NextFunction) {
  if (!req.usuario) {
    return res.status(401).json({ error: "No autenticado." });
  }
  if (req.usuario.debeCambiarPassword) {
    return res.status(403).json({ error: "Debe cambiar su contraseña antes de continuar." });
  }
  next();
}

// Requiere que el usuario tenga acceso concedido a esta app (Bondía/Fukutsu) — el
// listado de apps viaja embebido en el token (ver utils/auth.ts).
export function requireAppAccess(app: App) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      return res.status(401).json({ error: "No autenticado." });
    }
    if (!req.usuario.apps.includes(app)) {
      return res.status(403).json({ error: "No tiene acceso a esta aplicación." });
    }
    next();
  };
}

// Requiere poder editar esta área de Fukutsu: SUPERADMIN/ADMIN editan cualquier área sin
// necesitar asignación; EDITOR solo las áreas en su token (ver UserAreaRole); LECTOR nunca.
export function requireAreaEditor(area: Area) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      return res.status(401).json({ error: "No autenticado." });
    }
    const { rol, areas } = req.usuario;
    const puedeEditar = rol === "SUPERADMIN" || rol === "ADMIN" || (rol === "EDITOR" && areas.includes(area));
    if (!puedeEditar) {
      return res.status(403).json({ error: "No tiene permisos para editar esta área." });
    }
    next();
  };
}

export function requireRole(...roles: RolUsuario[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.usuario) {
      return res.status(401).json({ error: "No autenticado." });
    }
    if (!roles.includes(req.usuario.rol)) {
      return res.status(403).json({ error: "No tiene permisos para esta acción." });
    }
    next();
  };
}
