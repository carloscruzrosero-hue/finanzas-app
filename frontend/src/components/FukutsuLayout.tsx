import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { usuarioActual } from "./RutaProtegida";
import { IconoDashboard } from "./IconosFukutsu";
import { IsotipoFukutsuZ } from "./IsotipoFukutsuZ";
import { ICONO_AREA } from "../utils/iconosFukutsu";
import { AREAS, AREAS_LABEL } from "../types/fukutsu";

export function FukutsuLayout() {
  const navigate = useNavigate();
  const usuario = usuarioActual();
  const esAdmin = usuario?.rol === "SUPERADMIN" || usuario?.rol === "ADMIN";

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
          Proyectos
        </NavLink>

        {esAdmin && (
          <>
            <hr className="fk-sidebar-separador" />
            <NavLink to="/fukutsu/administracion" className={({ isActive }) => (isActive ? "active" : "")}>
              Usuarios
            </NavLink>
            <NavLink to="/fukutsu/administracion/indicadores" className={({ isActive }) => (isActive ? "active" : "")}>
              Catálogo de indicadores
            </NavLink>
          </>
        )}

        <hr className="fk-sidebar-separador" />
        <button type="button" className="fk-nav-item" onClick={cerrarSesion}>
          Cerrar sesión
        </button>
      </aside>

      <main className="fk-main">
        <Outlet />
      </main>
    </div>
  );
}
