import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, mensajeError } from "../services/api";
import type { AppNombre, RespuestaLogin } from "../types/auth";

// Pasado este umbral sin respuesta, asumimos que el backend (Render) o la base de
// datos (Supabase) estaban inactivos por el plan gratuito y recién se están
// reactivando — y se lo decimos al usuario en vez de dejar el botón en "Ingresando..."
// indefinidamente, que da la impresión de que la app se colgó.
const UMBRAL_REACTIVACION_MS = 4000;

export type EstadoLogin = "inactivo" | "enviando" | "reactivando";

export const TEXTO_BOTON_LOGIN: Record<EstadoLogin, string> = {
  inactivo: "Ingresar",
  enviando: "Ingresando...",
  reactivando: "Reactivando servidor...",
};

export function useLoginForm(app: AppNombre, rutaCambiarPassword: string, rutaHome: string) {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [estado, setEstado] = useState<EstadoLogin>("inactivo");
  const timerReactivacion = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timerReactivacion.current), []);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setEstado("enviando");
    timerReactivacion.current = setTimeout(() => setEstado("reactivando"), UMBRAL_REACTIVACION_MS);
    try {
      const { data } = await api.post<RespuestaLogin>("/auth/login", { email, password, app });
      localStorage.setItem("token", data.token);
      localStorage.setItem("usuario", JSON.stringify(data.usuario));
      navigate(data.usuario.debeCambiarPassword ? rutaCambiarPassword : rutaHome);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      clearTimeout(timerReactivacion.current);
      setEstado("inactivo");
    }
  }

  return { email, setEmail, password, setPassword, error, setError, estado, enviar };
}
