import { Alerta } from "../../components/Alerta";
import { IsotipoFukutsuZ } from "../../components/IsotipoFukutsuZ";
import { TEXTO_BOTON_LOGIN, useLoginForm } from "../../hooks/useLoginForm";
import fondoLogin from "../../assets/fukutsu-login-bg.jpg";

// Foto: Luise & Nic (unsplash.com/@lui_and_nic), Unsplash License (uso libre, sin
// atribución obligatoria). El degradado navy encima la lleva a la paleta de la marca y
// evita que compita con la tarjeta de login: la tarjeta queda siempre sólida y opaca.

// Login real (mismo backend que Bondía, app="FUKUTSU") — el resto de la identidad
// visual de Fukutsu (paleta/tipografía del manual de marca) se construye en la Fase 3,
// junto con el resto de la app. Por ahora solo esta pantalla usa sus colores.
export default function LoginFukutsu() {
  const { email, setEmail, password, setPassword, error, setError, estado, enviar } = useLoginForm(
    "FUKUTSU",
    "/fukutsu/cambiar-password",
    "/fukutsu"
  );

  return (
    <div
      className="pantalla-auth"
      style={{
        background: `linear-gradient(160deg, rgba(12,37,70,0.88), rgba(12,37,70,0.72) 45%, rgba(23,75,130,0.55)), url(${fondoLogin}) center / cover no-repeat`,
      }}
    >
      <div className="card auth-card" style={{ borderTop: "4px solid #38BDF8" }}>
        <h2 className="page-title" style={{ color: "#0C2546", display: "flex", alignItems: "center", gap: 10 }}>
          <IsotipoFukutsuZ size={30} tono="navy-sobre-claro" />
          Fukutsu<span style={{ color: "#38BDF8" }}>Z</span>
        </h2>
        <p className="auth-subtitulo">Operations Control</p>

        {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}

        <form className="auth-form" onSubmit={enviar}>
          <div className="field">
            <label htmlFor="email">Correo</label>
            <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">Contraseña</label>
            <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <button
            type="submit"
            className="btn"
            style={{ background: "#174B82", color: "#fff", justifyContent: "center", padding: 11 }}
            disabled={estado !== "inactivo"}
          >
            {TEXTO_BOTON_LOGIN[estado]}
          </button>
          {estado === "reactivando" && (
            <p className="auth-aviso-reactivacion">El servidor estaba inactivo y se está reactivando, puede tardar unos segundos.</p>
          )}
        </form>
      </div>
    </div>
  );
}
