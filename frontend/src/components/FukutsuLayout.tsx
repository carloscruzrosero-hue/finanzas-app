import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { usuarioActual } from "./RutaProtegida";
import { IconoAuditoria, IconoCatalogo, IconoCerrarSesion, IconoDashboard, IconoParametros, IconoProyectos, IconoUsuarios } from "./IconosFukutsu";
import { IsotipoFukutsuZ } from "./IsotipoFukutsuZ";
import { ICONO_AREA } from "../utils/iconosFukutsu";
import { AREAS, AREAS_LABEL, ROLES_USUARIO_LABEL } from "../types/fukutsu";

export function FukutsuLayout() {
  const navigate = useNavigate();
  const usuario = usuarioActual();
  const esAdmin = usuario?.rol === "SUPERADMIN" || usuario?.rol === "ADMIN";
  const esSuperAdmin = usuario?.rol === "SUPERADMIN";

  function cerrarSesion() {
    localStorage.removeItem("token");
    localStorage.removeItem("usuario");
    navigate("/fukutsu/login");
  }

  return (
    <div className="fk-shell">
      <aside className="fk-sidebar">
        <div className="fk-sidebar-brand">
          <IsotipoFukutsuZ size={26} tono="cyan-sobre-navy" />
          <div>
            <p className="fk-sidebar-brand-nombre">
              Fukutsu<span>Z</span>
            </p>
            <p className="fk-sidebar-brand-sub">OPERATIONS CONTROL</p>
          </div>
        </div>

        <NavLink to="/fukutsu" end className={({ isActive }) => (isActive ? "active" : "")}>
          <IconoDashboard size={18} /> Dashboard general
        </NavLink>
        {AREAS.map((area) => {
          const IconoArea = ICONO_AREA[area];
          return (
            <NavLink key={area} to={`/fukutsu/areas/${area}`} className={({ isActive }) => (isActive ? "active" : "")}>
              <IconoArea size={18} /> {AREAS_LABEL[area]}
            </NavLink>
          );
        })}
        <NavLink to="/fukutsu/proyectos" className={({ isActive }) => (isActive ? "active" : "")}>
          <IconoProyectos size={18} /> Proyectos
        </NavLink>

        {esAdmin && (
          <>
            <hr className="fk-sidebar-separador" />
            <NavLink to="/fukutsu/administracion" className={({ isActive }) => (isActive ? "active" : "")}>
              <IconoUsuarios size={18} /> Usuarios
            </NavLink>
            <NavLink to="/fukutsu/administracion/indicadores" className={({ isActive }) => (isActive ? "active" : "")}>
              <IconoCatalogo size={18} /> Catálogo de indicadores
            </NavLink>
            {esSuperAdmin && (
              <NavLink to="/fukutsu/auditoria" className={({ isActive }) => (isActive ? "active" : "")}>
                <IconoAuditoria size={18} /> Auditoría
              </NavLink>
            )}
            {esSuperAdmin && (
              <NavLink to="/fukutsu/parametros" className={({ isActive }) => (isActive ? "active" : "")}>
                <IconoParametros size={18} /> Parámetros
              </NavLink>
            )}
          </>
        )}
      </aside>

      <main className="fk-main">
        <div className="fk-topbar">
          <p className="fk-topbar-usuario">
            {usuario?.nombre}
            {usuario && <span className="fk-topbar-rol">{ROLES_USUARIO_LABEL[usuario.rol]}</span>}
          </p>
          <button type="button" className="fk-topbar-logout" onClick={cerrarSesion}>
            <IconoCerrarSesion size={16} /> Cerrar sesión
          </button>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
