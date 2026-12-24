import { Fragment, useEffect, useState } from "react";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";

// Registro de auditoría de Fukutsu: quién cambió qué y cuándo. Solo SUPERADMIN (la ruta
// del frontend y el endpoint /api/auditoria lo exigen por separado).

interface RegistroAuditoria {
  id: number;
  actorUserId: number | null;
  actorNombre: string;
  accion: string;
  entidad: string;
  entidadId: number | null;
  entidadNombre: string | null;
  valorAnterior: Record<string, unknown> | null;
  valorNuevo: Record<string, unknown> | null;
  fecha: string;
}

interface RespuestaAuditoria {
  total: number;
  pagina: number;
  porPagina: number;
  registros: RegistroAuditoria[];
}

interface OpcionesFiltro {
  actores: { id: number; nombre: string }[];
  entidades: string[];
  acciones: string[];
}

const ENTIDAD_LABEL: Record<string, string> = {
  Action: "Acción pendiente",
  Indicator: "Indicador",
  IndicatorValue: "Dato de indicador",
  Project: "Proyecto",
  Usuario: "Usuario",
  AppAccess: "Acceso a apps",
  UserAreaRole: "Áreas de usuario",
  Risk: "Riesgo",
  AreaCatalogo: "Paleta de áreas",
};

const ACCION_LABEL: Record<string, string> = {
  CREAR: "Creó",
  ACTUALIZAR: "Modificó",
  ELIMINAR: "Eliminó",
  COMENTAR: "Comentó",
  CREAR_SUBTAREA: "Agregó subtarea",
  ACTUALIZAR_SUBTAREA: "Modificó subtarea",
  ELIMINAR_SUBTAREA: "Eliminó subtarea",
  ACTUALIZAR_META_ANUAL: "Modificó meta anual",
  AGREGAR_HITO: "Agregó hito",
  ACTUALIZAR_HITO: "Modificó hito",
  AGREGAR_BITACORA: "Agregó bitácora",
  RESETEAR_PASSWORD: "Reseteó contraseña",
  ACTIVAR: "Activó",
  DESACTIVAR: "Desactivó",
};

function etiqueta(mapa: Record<string, string>, valor: string): string {
  return mapa[valor] ?? valor;
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-EC", { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function valorTexto(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleDateString("es-EC");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

// Nombre del registro afectado: el actual si todavía existe, si no lo que haya quedado
// guardado en el propio log (p. ej. el título de una acción ya eliminada).
function nombreAfectado(r: RegistroAuditoria): string {
  if (r.entidadNombre) return r.entidadNombre;
  const guardado = r.valorAnterior ?? r.valorNuevo ?? {};
  const candidato = guardado.titulo ?? guardado.nombre;
  if (typeof candidato === "string") return `${candidato}${r.accion === "ELIMINAR" ? " (eliminado)" : ""}`;
  return r.entidadId !== null ? `#${r.entidadId}` : "—";
}

function DetalleCambio({ r }: { r: RegistroAuditoria }) {
  const antes = r.valorAnterior ?? {};
  const despues = r.valorNuevo ?? {};
  const campos = [...new Set([...Object.keys(antes), ...Object.keys(despues)])];
  if (campos.length === 0) return <p className="text-muted">Sin detalle registrado.</p>;
  return (
    <table className="fk-auditoria-detalle">
      <thead>
        <tr>
          <th>Campo</th>
          <th>Antes</th>
          <th>Después</th>
        </tr>
      </thead>
      <tbody>
        {campos.map((c) => (
          <tr key={c}>
            <td>{c}</td>
            <td>{c in antes ? valorTexto(antes[c]) : "—"}</td>
            <td>{c in despues ? valorTexto(despues[c]) : "—"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const FILTROS_VACIOS = { desde: "", hasta: "", actorUserId: "", entidad: "", accion: "" };

export default function Auditoria() {
  const [datos, setDatos] = useState<RespuestaAuditoria | null>(null);
  const [opciones, setOpciones] = useState<OpcionesFiltro>({ actores: [], entidades: [], acciones: [] });
  const [filtros, setFiltros] = useState(FILTROS_VACIOS);
  const [pagina, setPagina] = useState(1);
  const [abiertoId, setAbiertoId] = useState<number | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<OpcionesFiltro>("/auditoria/filtros")
      .then((res) => setOpciones(res.data))
      .catch((err) => setError(mensajeError(err)));
  }, []);

  useEffect(() => {
    // Días completos en la zona horaria del usuario: desde la medianoche local del día
    // "desde" hasta la medianoche local del día siguiente a "hasta" (exclusivo).
    const hastaExclusivo = filtros.hasta ? new Date(`${filtros.hasta}T00:00:00`) : null;
    if (hastaExclusivo) hastaExclusivo.setDate(hastaExclusivo.getDate() + 1);
    let cancelado = false;
    api
      .get<RespuestaAuditoria>("/auditoria", {
        params: {
          pagina,
          porPagina: 50,
          desde: filtros.desde ? new Date(`${filtros.desde}T00:00:00`).toISOString() : undefined,
          hasta: hastaExclusivo ? hastaExclusivo.toISOString() : undefined,
          actorUserId: filtros.actorUserId || undefined,
          entidad: filtros.entidad || undefined,
          accion: filtros.accion || undefined,
        },
      })
      .then((res) => {
        if (!cancelado) setDatos(res.data);
      })
      .catch((err) => {
        if (!cancelado) setError(mensajeError(err));
      })
      .finally(() => {
        if (!cancelado) setCargando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [filtros, pagina]);

  function cambiarFiltro(campo: keyof typeof FILTROS_VACIOS, valor: string) {
    setCargando(true);
    setPagina(1);
    setAbiertoId(null);
    setFiltros({ ...filtros, [campo]: valor });
  }

  function limpiarFiltros() {
    setCargando(true);
    setPagina(1);
    setAbiertoId(null);
    setFiltros(FILTROS_VACIOS);
  }

  function irAPagina(p: number) {
    setCargando(true);
    setAbiertoId(null);
    setPagina(p);
  }

  const totalPaginas = datos ? Math.max(1, Math.ceil(datos.total / datos.porPagina)) : 1;

  return (
    <div>
      <h2 className="fk-titulo">Auditoría</h2>
      <p className="fk-subtitulo">Registro de quién creó, modificó o eliminó información en Fukutsu, y cuándo. Visible solo para el superadministrador.</p>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}

      <div className="fk-card fk-auditoria-filtros">
        <div className="field">
          <label>Desde</label>
          <input type="date" value={filtros.desde} onChange={(e) => cambiarFiltro("desde", e.target.value)} />
        </div>
        <div className="field">
          <label>Hasta</label>
          <input type="date" value={filtros.hasta} onChange={(e) => cambiarFiltro("hasta", e.target.value)} />
        </div>
        <div className="field">
          <label>Usuario</label>
          <select value={filtros.actorUserId} onChange={(e) => cambiarFiltro("actorUserId", e.target.value)}>
            <option value="">Todos</option>
            {opciones.actores.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Tipo de registro</label>
          <select value={filtros.entidad} onChange={(e) => cambiarFiltro("entidad", e.target.value)}>
            <option value="">Todos</option>
            {opciones.entidades.map((e) => (
              <option key={e} value={e}>
                {etiqueta(ENTIDAD_LABEL, e)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Acción</label>
          <select value={filtros.accion} onChange={(e) => cambiarFiltro("accion", e.target.value)}>
            <option value="">Todas</option>
            {opciones.acciones.map((a) => (
              <option key={a} value={a}>
                {etiqueta(ACCION_LABEL, a)}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ alignSelf: "end" }}>
          <button type="button" className="btn btn-secondary" onClick={limpiarFiltros}>
            Limpiar filtros
          </button>
        </div>
      </div>

      <div className="fk-card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="fk-auditoria-tabla">
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th>Usuario</th>
              <th>Acción</th>
              <th>Tipo</th>
              <th>Registro afectado</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {datos && datos.registros.length === 0 && (
              <tr>
                <td colSpan={6} className="text-muted">
                  No hay registros con estos filtros.
                </td>
              </tr>
            )}
            {datos?.registros.map((r) => (
              <Fragment key={r.id}>
                <tr>
                  <td style={{ whiteSpace: "nowrap" }}>{fechaHora(r.fecha)}</td>
                  <td>{r.actorNombre}</td>
                  <td>
                    <span className={`fk-auditoria-accion fk-auditoria-accion-${r.accion.startsWith("ELIMINAR") ? "eliminar" : r.accion.startsWith("CREAR") || r.accion.startsWith("AGREGAR") ? "crear" : "otro"}`}>
                      {etiqueta(ACCION_LABEL, r.accion)}
                    </span>
                  </td>
                  <td>{etiqueta(ENTIDAD_LABEL, r.entidad)}</td>
                  <td>{nombreAfectado(r)}</td>
                  <td>
                    <button type="button" className="btn btn-secondary fk-auditoria-ver" onClick={() => setAbiertoId(abiertoId === r.id ? null : r.id)}>
                      {abiertoId === r.id ? "Ocultar" : "Ver detalle"}
                    </button>
                  </td>
                </tr>
                {abiertoId === r.id && (
                  <tr className="fk-auditoria-fila-detalle">
                    <td colSpan={6}>
                      <DetalleCambio r={r} />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {datos && (
        <div className="flex-between" style={{ marginTop: 12 }}>
          <span className="text-muted" style={{ fontSize: "0.85rem" }}>
            {cargando ? "Cargando..." : `${datos.total} registro(s) · página ${datos.pagina} de ${totalPaginas}`}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-secondary" disabled={pagina <= 1 || cargando} onClick={() => irAPagina(pagina - 1)}>
              Anterior
            </button>
            <button type="button" className="btn btn-secondary" disabled={pagina >= totalPaginas || cargando} onClick={() => irAPagina(pagina + 1)}>
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
