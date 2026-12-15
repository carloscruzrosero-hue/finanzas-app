import { Navigate, Outlet } from "react-router-dom";
import type { AppNombre, RolUsuario, Usuario } from "../types/auth";

export function usuarioActual(): Usuario | null {
  const token = localStorage.getItem("token");
  const crudo = localStorage.getItem("usuario");
  if (!token || !crudo) return null;
  try {
    return JSON.parse(crudo) as Usuario;
  } catch {
    return null;
  }
}

// Guard de ruta por app: sin sesión -> login de esa app; sin acceso a esa app -> selector;
// con cambio de contraseña pendiente -> pantalla de cambio; si no, deja pasar (<Outlet/>).
// `rolesPermitidos` restringe además por rol (ej. pantallas de administración) — en ese
// caso, sin el rol requerido redirige al home de la app, no al selector ni al login.
// La validación real de permisos vive en el backend (ver middleware/auth.ts); esto solo
// evita que el usuario vea pantallas a las que de todas formas la API le negaría acceso.
export function RutaProtegida({ app, rolesPermitidos }: { app: AppNombre; rolesPermitidos?: RolUsuario[] }) {
  const usuario = usuarioActual();
  const loginUrl = `/${app.toLowerCase()}/login`;
  const cambiarPasswordUrl = `/${app.toLowerCase()}/cambiar-password`;
  const homeUrl = `/${app.toLowerCase()}`;

  if (!usuario) return <Navigate to={loginUrl} replace />;
  if (!usuario.apps.includes(app)) return <Navigate to="/" replace />;
  if (usuario.debeCambiarPassword) return <Navigate to={cambiarPasswordUrl} replace />;
  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) return <Navigate to={homeUrl} replace />;

  return <Outlet />;
}
