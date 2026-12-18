import { Alerta } from "../../components/Alerta";
import { TEXTO_BOTON_LOGIN, useLoginForm } from "../../hooks/useLoginForm";

export default function LoginBondia() {
  const { email, setEmail, password, setPassword, error, setError, estado, enviar } = useLoginForm(
    "BONDIA",
    "/bondia/cambiar-password",
    "/bondia"
  );

  return (
    <div className="pantalla-auth">
      <div className="card auth-card">
        <h2 className="page-title">BONDIA</h2>
        <p className="auth-subtitulo">Ingresa a tus finanzas personales</p>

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
          <button type="submit" className="btn btn-primary" disabled={estado !== "inactivo"}>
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
