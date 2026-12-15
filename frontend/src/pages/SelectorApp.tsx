import { Link } from "react-router-dom";

export default function SelectorApp() {
  return (
    <div className="pantalla-auth pantalla-auth-columna">
      <h2 className="page-title selector-apps-titulo">¿A cuál app quieres entrar?</h2>
      <div className="selector-apps">
        <Link to="/bondia/login" className="tarjeta-app">
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--color-navy)" }}>BONDIA</div>
          <p>Finanzas personales</p>
        </Link>

        <Link to="/fukutsu/login" className="tarjeta-app" style={{ borderTop: "4px solid #38BDF8" }}>
          <div style={{ fontSize: "1.8rem", fontWeight: 800, color: "#0C2546" }}>
            Fukutsu<span style={{ color: "#38BDF8" }}>Z</span>
          </div>
          <p>Operations Control</p>
        </Link>
      </div>
    </div>
  );
}
