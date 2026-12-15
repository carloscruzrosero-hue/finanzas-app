import { useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api, mensajeError } from "../services/api";
import { Alerta } from "../components/Alerta";
import type { RespuestaLogin } from "../types/auth";

// Compartida entre Bondía y Fukutsu — usa la ruta actual para saber a dónde volver
// después de cambiar la contraseña, en vez de tener una copia por app.
export default function CambiarPassword() {
  const { pathname } = useLocation();
  const esFukutsu = pathname.startsWith("/fukutsu");
  const navigate = useNavigate();

  const [passwordActual, setPasswordActual] = useState("");
  const [passwordNueva, setPasswordNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (passwordNueva !== confirmacion) {
      setError("La confirmación no coincide con la nueva contraseña.");
      return;
    }
    setCargando(true);
    try {
      const { data } = await api.post<RespuestaLogin>("/auth/change-password", { passwordActual, passwordNueva });
      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      navigate(esFukutsu ? "/fukutsu" : "/bondia");
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="pantalla-auth">
      <div className="card auth-card">
        <h2 className="page-title">Cambia tu contraseña</h2>
        <p className="auth-subtitulo">Es tu primer ingreso — define una contraseña nueva para continuar.</p>

        {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}

        <form className="auth-form" onSubmit={enviar}>
          <div className="field">
            <label htmlFor="passwordActual">Contraseña actual</label>
            <input
              id="passwordActual"
              type="password"
              required
              value={passwordActual}
              onChange={(e) => setPasswordActual(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="passwordNueva">Nueva contraseña</label>
            <input
              id="passwordNueva"
              type="password"
              required
              minLength={8}
              value={passwordNueva}
              onChange={(e) => setPasswordNueva(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="confirmacion">Confirma la nueva contraseña</label>
            <input
              id="confirmacion"
              type="password"
              required
              minLength={8}
              value={confirmacion}
              onChange={(e) => setConfirmacion(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={cargando}>
            {cargando ? "Guardando..." : "Guardar y continuar"}
          </button>
        </form>
      </div>
    </div>
  );
}
