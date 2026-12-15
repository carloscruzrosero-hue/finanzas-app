import { Link } from "react-router-dom";
import { usuarioActual } from "../../components/RutaProtegida";

export default function PlaceholderFukutsu() {
  const usuario = usuarioActual();
  const esAdmin = usuario?.rol === "SUPERADMIN" || usuario?.rol === "ADMIN";

  return (
    <div className="pantalla-auth" style={{ background: "#F1F6FC" }}>
      <div className="card auth-card" style={{ textAlign: "center", borderTop: "4px solid #38BDF8" }}>
        <h2 className="page-title" style={{ color: "#0C2546" }}>
          Fukutsu<span style={{ color: "#38BDF8" }}>Z</span>
        </h2>
        <p className="auth-subtitulo">Próximamente — este módulo se construye en las siguientes fases.</p>
        {esAdmin && (
          <Link
            to="/fukutsu/administracion"
            className="btn"
            style={{ background: "#174B82", color: "#fff", marginTop: 12, textDecoration: "none", justifyContent: "center" }}
          >
            Administración de usuarios
          </Link>
        )}
      </div>
    </div>
  );
}
