import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { IsotipoFukutsuZ } from "../../components/IsotipoFukutsuZ";
import type { RespuestaLogin } from "../../types/auth";

// Login real (mismo backend que Bondía, app="FUKUTSU") — el resto de la identidad
// visual de Fukutsu (paleta/tipografía del manual de marca) se construye en la Fase 3,
// junto con el resto de la app. Por ahora solo esta pantalla usa sus colores.
export default function LoginFukutsu() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setCargando(true);
    try {
      const { data } = await api.post<RespuestaLogin>("/auth/login", { email, password, app: "FUKUTSU" });
      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      navigate(data.usuario.debeCambiarPassword ? "/fukutsu/cambiar-password" : "/fukutsu");
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="pantalla-auth" style={{ background: "#F1F6FC" }}>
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
          <button type="submit" className="btn" style={{ background: "#174B82", color: "#fff", justifyContent: "center", padding: 11 }} disabled={cargando}>
            {cargando ? "Ingresando..." : "Ingresar"}
          </button>
        </form>
      </div>
    </div>
  );
}
