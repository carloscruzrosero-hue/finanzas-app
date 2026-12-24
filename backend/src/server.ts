import "dotenv/config";
import express from "express";
import cors from "cors";
import { errorHandler } from "./middleware/errorHandler";
import { requireAppAccess, requireAuth, requireRole, requireSinCambioPendiente } from "./middleware/auth";
import authRoutes from "./routes/auth.routes";
import usuariosRoutes from "./routes/usuarios.routes";
import indicadoresRoutes from "./routes/indicadores.routes";
import accionesRoutes from "./routes/acciones.routes";
import proyectosRoutes from "./routes/proyectos.routes";
import riesgosRoutes from "./routes/riesgos.routes";
import areasCatalogoRoutes from "./routes/areasCatalogo.routes";
import auditoriaRoutes from "./routes/auditoria.routes";
import cuentasRoutes from "./routes/cuentas.routes";
import categoriasRoutes from "./routes/categorias.routes";
import transaccionesRoutes from "./routes/transacciones.routes";
import ordenesPermanentesRoutes from "./routes/ordenesPermanentes.routes";
import deudasRoutes from "./routes/deudas.routes";
import transaccionesProgramadasRoutes from "./routes/transaccionesProgramadas.routes";
import reportesRoutes from "./routes/reportes.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import { iniciarEjecucionTransaccionesProgramadas } from "./jobs/ejecutarTransaccionesProgramadas";
import { iniciarGeneracionOrdenesPermanentes } from "./jobs/generarOrdenesPermanentes";

const app = express();

const origenesPermitidos = (process.env.CORS_ORIGIN || "http://localhost:5173").split(",").map((o) => o.trim());
app.use(cors({ origin: origenesPermitidos }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ estado: "ok" });
});

app.use("/api/auth", authRoutes);

// Administración de usuarios/accesos/roles por área — solo SUPERADMIN/ADMIN (ver
// usuarios.routes.ts; no hay ningún endpoint ahí que un EDITOR/LECTOR deba usar).
app.use("/api/usuarios", requireAuth, requireSinCambioPendiente, requireRole("SUPERADMIN", "ADMIN"), usuariosRoutes);

// Fukutsu: catálogo de indicadores + ingreso mensual — permisos por rol/área se validan
// dentro de indicadores.routes.ts (no todo el router es admin-only, a diferencia de
// /api/usuarios).
const requireFukutsu = [requireAuth, requireSinCambioPendiente, requireAppAccess("FUKUTSU")];
app.use("/api/indicadores", requireFukutsu, indicadoresRoutes);
app.use("/api/acciones", requireFukutsu, accionesRoutes);
app.use("/api/proyectos", requireFukutsu, proyectosRoutes);
app.use("/api/riesgos", requireFukutsu, riesgosRoutes);
app.use("/api/areas-catalogo", requireFukutsu, areasCatalogoRoutes);

// Registro de auditoría de Fukutsu: solo SUPERADMIN (ni siquiera ADMIN), porque incluye
// los cambios que hacen los propios administradores.
app.use("/api/auditoria", requireFukutsu, requireRole("SUPERADMIN"), auditoriaRoutes);

// Bondía: mismas rutas de siempre, ahora detrás de auth + acceso a la app BONDIA.
// Además del acceso a la app, Bondía exige rol SUPERADMIN (ver validarAccesoBondia en
// usuarios.routes.ts): así un acceso otorgado antes de esa regla, o un token aún vigente
// de alguien a quien se le cambió el rol, tampoco puede leer las finanzas personales.
const requireBondia = [requireAuth, requireSinCambioPendiente, requireAppAccess("BONDIA"), requireRole("SUPERADMIN")];
app.use("/api/cuentas", requireBondia, cuentasRoutes);
app.use("/api/categorias", requireBondia, categoriasRoutes);
app.use("/api/transacciones", requireBondia, transaccionesRoutes);
app.use("/api/ordenes-permanentes", requireBondia, ordenesPermanentesRoutes);
app.use("/api/deudas", requireBondia, deudasRoutes);
app.use("/api/transacciones-programadas", requireBondia, transaccionesProgramadasRoutes);
app.use("/api/reportes", requireBondia, reportesRoutes);
app.use("/api/dashboard", requireBondia, dashboardRoutes);

app.use(errorHandler);

const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, () => {
  console.log(`API de finanzas-app escuchando en http://localhost:${PORT}`);
  iniciarEjecucionTransaccionesProgramadas();
  iniciarGeneracionOrdenesPermanentes();
});
