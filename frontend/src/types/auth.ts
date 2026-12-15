import type { Area } from "./fukutsu";

export type AppNombre = "BONDIA" | "FUKUTSU";
export type RolUsuario = "SUPERADMIN" | "ADMIN" | "EDITOR" | "LECTOR";

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: RolUsuario;
  apps: AppNombre[];
  areas: Area[];
  debeCambiarPassword: boolean;
}

export interface RespuestaLogin {
  token: string;
  usuario: Usuario;
}
