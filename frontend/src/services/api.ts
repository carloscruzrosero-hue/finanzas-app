import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:4000/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// A diferencia de una app con un solo login, acá hay dos (/bondia/login y
// /fukutsu/login) — el redirect en 401 usa la ruta actual para saber a cuál mandar.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
      const app = window.location.pathname.startsWith("/fukutsu") ? "fukutsu" : "bondia";
      const loginUrl = `/${app}/login`;
      if (!window.location.pathname.startsWith(loginUrl)) {
        window.location.href = loginUrl;
      }
    }
    return Promise.reject(error);
  }
);

export function mensajeError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.response) {
      return err.response.data?.error || "Ocurrió un error inesperado.";
    }
    // Sin response (no "Credenciales inválidas" ni ningún otro error del backend): la
    // petición no llegó a completarse. En Render/Supabase free tier esto pasa seguido
    // cuando el backend o la base de datos estaban inactivos y recién están
    // reactivándose — mostrar el "Network Error" crudo de axios confunde al usuario.
    return "No se pudo conectar con el servidor. Si estuvo inactivo puede tardar unos segundos en reactivarse — espera un momento e intenta de nuevo.";
  }
  return "Ocurrió un error inesperado.";
}
