import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { AREAS, AREAS_LABEL } from "../../types/fukutsu";
import type { DireccionIndicador, Indicator, RegistroAuditoria } from "../../types/fukutsu";
import { formatoFecha } from "../../utils/formato";

const DIRECCIONES: { value: DireccionIndicador; label: string }[] = [
  { value: "MAS_ALTO_MEJOR", label: "Más alto es mejor" },
  { value: "MAS_BAJO_MEJOR", label: "Más bajo es mejor" },
];

interface FormularioIndicador {
  nombre: string;
  areas: string[];
  unidad: string;
  direccion: DireccionIndicador;
  metaDefecto: string;
  umbralVerde: string;
  umbralAmarillo: string;
  orden: string;
}

const FORM_VACIO: FormularioIndicador = {
  nombre: "",
  areas: [AREAS[0]],
  unidad: "%",
  direccion: "MAS_ALTO_MEJOR",
  metaDefecto: "",
  umbralVerde: "100",
  umbralAmarillo: "90",
  orden: "0",
};

export default function CatalogoIndicadores() {
  const [indicadores, setIndicadores] = useState<Indicator[]>([]);
  const [form, setForm] = useState<FormularioIndicador>(FORM_VACIO);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [historialDeId, setHistorialDeId] = useState<number | null>(null);
  const [historial, setHistorial] = useState<RegistroAuditoria[]>([]);
  const [metaAnualDeId, setMetaAnualDeId] = useState<number | null>(null);
  const [metaAnualForm, setMetaAnualForm] = useState({ anio: String(new Date().getFullYear()), meta: "" });
  const [guardandoMetaAnual, setGuardandoMetaAnual] = useState(false);
  const [mostrarInactivos, setMostrarInactivos] = useState(false);

  const indicadoresVisibles = mostrarInactivos ? indicadores : indicadores.filter((ind) => ind.activo);

  function cargar() {
    api
      .get<Indicator[]>("/indicadores", { params: { incluirInactivos: "true" } })
      .then((res) => setIndicadores(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(cargar, []);

  function alternarArea(area: string) {
    setForm((f) => ({
      ...f,
      areas: f.areas.includes(area) ? f.areas.filter((a) => a !== area) : [...f.areas, area],
    }));
  }

  function editar(ind: Indicator) {
    setEditandoId(ind.id);
    setForm({
      nombre: ind.nombre,
      areas: ind.areas,
      unidad: ind.unidad,
      direccion: ind.direccion,
      metaDefecto: ind.metaDefecto === null ? "" : String(ind.metaDefecto),
      umbralVerde: String(ind.umbralVerde),
      umbralAmarillo: String(ind.umbralAmarillo),
      orden: String(ind.orden),
    });
    setMostrarForm(true);
  }

  function cancelar() {
    setEditandoId(null);
    setForm(FORM_VACIO);
    setMostrarForm(false);
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    if (form.areas.length === 0) {
      setError("Selecciona al menos un área.");
      return;
    }
    const payload = {
      nombre: form.nombre,
      areas: form.areas,
      unidad: form.unidad,
      direccion: form.direccion,
      metaDefecto: form.metaDefecto === "" ? undefined : Number(form.metaDefecto),
      umbralVerde: Number(form.umbralVerde),
      umbralAmarillo: Number(form.umbralAmarillo),
      orden: Number(form.orden),
    };
    try {
      if (editandoId) {
        await api.put(`/indicadores/${editandoId}`, payload);
        setExito("Indicador actualizado.");
      } else {
        await api.post("/indicadores", payload);
        setExito("Indicador creado.");
      }
      cancelar();
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  function verHistorial(ind: Indicator) {
    setError("");
    api
      .get<RegistroAuditoria[]>("/usuarios/auditoria", { params: { entidad: "Indicator", entidadId: ind.id } })
      .then((res) => {
        setHistorial(res.data);
        setHistorialDeId(ind.id);
      })
      .catch((err) => setError(mensajeError(err)));
  }

  function abrirMetaAnual(ind: Indicator) {
    if (metaAnualDeId === ind.id) {
      setMetaAnualDeId(null);
      return;
    }
    setError("");
    setMetaAnualForm({ anio: String(new Date().getFullYear()), meta: ind.metaDefecto === null ? "" : String(ind.metaDefecto) });
    setMetaAnualDeId(ind.id);
  }

  async function guardarMetaAnual(ind: Indicator) {
    if (metaAnualForm.meta === "") {
      setError("Ingresa un valor de meta.");
      return;
    }
    setError("");
    setExito("");
    setGuardandoMetaAnual(true);
    try {
      await api.put(`/indicadores/${ind.id}/meta-anual`, {
        anio: Number(metaAnualForm.anio),
        meta: Number(metaAnualForm.meta),
      });
      setExito(`Meta aplicada a los 12 meses de ${metaAnualForm.anio} en "${ind.nombre}".`);
      setMetaAnualDeId(null);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardandoMetaAnual(false);
    }
  }

  async function alternarActivo(ind: Indicator) {
    setError("");
    try {
      await api.put(`/indicadores/${ind.id}`, { activo: !ind.activo });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 16 }}>
        <h2 className="fk-titulo" style={{ marginBottom: 0 }}>
          Catálogo de indicadores
        </h2>
        <button className="btn" style={{ background: "#0062CE", color: "#fff" }} onClick={() => (mostrarForm ? cancelar() : setMostrarForm(true))}>
          {mostrarForm ? "Cancelar" : "+ Nuevo indicador"}
        </button>
      </div>

        {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
        {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

        <label className="fk-filtro-inactivos">
          <input type="checkbox" checked={mostrarInactivos} onChange={(e) => setMostrarInactivos(e.target.checked)} />
          Mostrar también los indicadores inactivos
        </label>

        {mostrarForm && (
          <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && cancelar()}>
            <div className="fk-modal">
              <div className="fk-modal-header">
                <h3>{editandoId ? "Editar indicador" : "Nuevo indicador"}</h3>
                <button type="button" className="fk-modal-cerrar" onClick={cancelar}>
                  ×
                </button>
              </div>
              <form onSubmit={guardar} className="fk-modal-body">
            <div className="form-grid">
              <div className="field">
                <label>Nombre</label>
                <input required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              </div>
              <div className="field" style={{ gridColumn: "1 / -1" }}>
                <label>Áreas</label>
                <p className="text-muted" style={{ fontSize: "0.8rem", margin: "0 0 6px" }}>
                  Un indicador compartido entre varias áreas (p. ej. "Costo de póliza") se actualiza desde cualquiera de
                  ellas y se ve en todas.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  {AREAS.map((a) => (
                    <label key={a} style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 400 }}>
                      <input type="checkbox" checked={form.areas.includes(a)} onChange={() => alternarArea(a)} />
                      {AREAS_LABEL[a]}
                    </label>
                  ))}
                </div>
              </div>
              <div className="field">
                <label>Unidad</label>
                <input required placeholder="%, USD, #, horas..." value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })} />
              </div>
              <div className="field">
                <label>Dirección</label>
                <select value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value as DireccionIndicador })}>
                  {DIRECCIONES.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Meta por defecto</label>
                <input type="number" step="0.01" value={form.metaDefecto} onChange={(e) => setForm({ ...form, metaDefecto: e.target.value })} />
              </div>
              <div className="field">
                <label>Umbral verde (%)</label>
                <input required type="number" step="0.1" value={form.umbralVerde} onChange={(e) => setForm({ ...form, umbralVerde: e.target.value })} />
              </div>
              <div className="field">
                <label>Umbral amarillo (%)</label>
                <input
                  required
                  type="number"
                  step="0.1"
                  value={form.umbralAmarillo}
                  onChange={(e) => setForm({ ...form, umbralAmarillo: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Orden</label>
                <input required type="number" value={form.orden} onChange={(e) => setForm({ ...form, orden: e.target.value })} />
              </div>
            </div>
            <div className="field" style={{ marginTop: 16 }}>
              <button type="submit" className="btn" style={{ background: "#0062CE", color: "#fff" }}>
                {editandoId ? "Guardar cambios" : "Crear indicador"}
              </button>
            </div>
              </form>
            </div>
          </div>
        )}

        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Área</th>
                <th>Nombre</th>
                <th>Unidad</th>
                <th>Dirección</th>
                <th>Meta</th>
                <th>Umbrales</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {indicadoresVisibles.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-muted" style={{ textAlign: "center", padding: 24 }}>
                    {indicadores.length === 0 ? "No hay indicadores en el catálogo todavía." : "No hay indicadores activos con este filtro."}
                  </td>
                </tr>
              )}
              {indicadoresVisibles.map((ind) => (
                <tr key={ind.id}>
                  <td>{ind.areas.map((a) => AREAS_LABEL[a]).join(", ")}</td>
                  <td>{ind.nombre}</td>
                  <td>{ind.unidad}</td>
                  <td>{ind.direccion === "MAS_ALTO_MEJOR" ? "↑ Más alto mejor" : "↓ Más bajo mejor"}</td>
                  <td>{ind.metaDefecto ?? "—"}</td>
                  <td>
                    {ind.umbralVerde}% / {ind.umbralAmarillo}%
                  </td>
                  <td>
                    <span style={{ color: ind.activo ? "var(--fk-exito)" : "var(--fk-critico)", fontWeight: 600 }}>{ind.activo ? "Activo" : "Inactivo"}</span>
                  </td>
                  <td className="gap-sm">
                    <button className="btn btn-secondary" onClick={() => editar(ind)}>
                      Editar
                    </button>
                    <button className={`btn ${ind.activo ? "btn-danger" : "btn-secondary"}`} onClick={() => alternarActivo(ind)}>
                      {ind.activo ? "Desactivar" : "Activar"}
                    </button>
                    <button className="btn btn-secondary" onClick={() => abrirMetaAnual(ind)}>
                      {metaAnualDeId === ind.id ? "Cancelar" : "Meta anual"}
                    </button>
                    <button className="btn btn-secondary" onClick={() => verHistorial(ind)}>
                      Ver historial
                    </button>
                  </td>
                </tr>
              ))}
              {metaAnualDeId !== null &&
                indicadores
                  .filter((ind) => ind.id === metaAnualDeId)
                  .map((ind) => (
                    <tr key={`meta-anual-${ind.id}`}>
                      <td colSpan={8} style={{ background: "#f8fafc" }}>
                        <p style={{ fontWeight: 600, fontSize: "0.85rem", margin: "8px 0" }}>
                          Aplicar la misma meta a los 12 meses — {ind.nombre}
                        </p>
                        <p className="text-muted" style={{ fontSize: "0.8rem", margin: "0 0 10px" }}>
                          Sobrescribe la meta de cada mes del año elegido (no toca los valores Real ya cargados). Útil
                          cuando la meta es la misma todo el año, en vez de entrarla mes a mes en "Ingreso de datos".
                        </p>
                        <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
                          <div className="field" style={{ margin: 0 }}>
                            <label>Año</label>
                            <input
                              type="number"
                              value={metaAnualForm.anio}
                              onChange={(e) => setMetaAnualForm({ ...metaAnualForm, anio: e.target.value })}
                              style={{ width: 100 }}
                            />
                          </div>
                          <div className="field" style={{ margin: 0 }}>
                            <label>Meta ({ind.unidad})</label>
                            <input
                              type="number"
                              step="0.01"
                              value={metaAnualForm.meta}
                              onChange={(e) => setMetaAnualForm({ ...metaAnualForm, meta: e.target.value })}
                              style={{ width: 120 }}
                            />
                          </div>
                          <button
                            className="btn"
                            style={{ background: "#0062CE", color: "#fff" }}
                            disabled={guardandoMetaAnual}
                            onClick={() => guardarMetaAnual(ind)}
                          >
                            {guardandoMetaAnual ? "Aplicando..." : "Aplicar a los 12 meses"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        {historialDeId !== null &&
          indicadores
            .filter((ind) => ind.id === historialDeId)
            .map((ind) => (
              <div key={`historial-${ind.id}`} className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setHistorialDeId(null)}>
                <div className="fk-modal">
                  <div className="fk-modal-header">
                    <h3>Historial de cambios — {ind.nombre}</h3>
                    <button type="button" className="fk-modal-cerrar" onClick={() => setHistorialDeId(null)}>
                      ×
                    </button>
                  </div>
                  <div className="fk-modal-body">
                    {historial.length === 0 ? (
                      <p className="text-muted" style={{ fontSize: "0.85rem" }}>Sin cambios registrados todavía.</p>
                    ) : (
                      historial.map((r) => (
                        <p key={r.id} style={{ fontSize: "0.82rem", margin: "4px 0" }}>
                          <strong>{formatoFecha(r.fecha)}</strong> · {r.actorNombre} · {r.accion}
                          {r.valorNuevo && <span className="text-muted"> — {JSON.stringify(r.valorNuevo)}</span>}
                        </p>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ))}
    </div>
  );
}
