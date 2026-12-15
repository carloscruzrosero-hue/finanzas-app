export type AppNombre = "BONDIA" | "FUKUTSU";
export type RolUsuario = "SUPERADMIN" | "ADMIN" | "USUARIO";

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: RolUsuario;
  apps: AppNombre[];
  debeCambiarPassword: boolean;
}

export interface RespuestaLogin {
  token: string;
  usuario: Usuario;
}
