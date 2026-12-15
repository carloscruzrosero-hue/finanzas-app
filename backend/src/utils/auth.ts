import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { App, Area, RolUsuario } from "./constants";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "8h";

// apps/areas/debeCambiarPassword van embebidos en el token (no se re-consultan en cada
// request) para que requireAppAccess/requireAreaEditor no necesiten una consulta extra a
// la base de datos. A cambio, revocar un acceso o reactivar el flag de cambio de
// contraseña solo aplica desde el siguiente login (token vigente hasta por 8h).
export interface TokenPayload {
  id: number;
  nombre: string;
  email: string;
  rol: RolUsuario;
  apps: App[];
  areas: Area[];
  debeCambiarPassword: boolean;
}

export function firmarToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verificarToken(token: string): TokenPayload {
  return jwt.verify(token, JWT_SECRET) as TokenPayload;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function compararPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
