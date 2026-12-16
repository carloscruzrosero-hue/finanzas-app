import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, mensajeError } from "../services/api";
import { Alerta } from "./Alerta";
import { ESTADOS_ACCION, ESTADOS_ACCION_LABEL } from "../types/fukutsu";
import type { Action, Area, EstadoAccion, Indicator } from "../types/fukutsu";
import { fechaInputAIso, formatoFecha, isoAFechaInput } from "../utils/formato";

interface FormularioAccion {
  titulo: string;
  descripcion: string;
  indicatorId: string;
  responsable: string;
  fechaCompromiso: string;
  estado: EstadoAccion;
  pctAvance: string;
}

const FORM_VACIO: FormularioAccion = {
  titulo: "",
  descripcion: "",
  indicatorId: "",
  responsable: "",
  fechaCompromiso: "",
  estado: "ABIERTA",
  pctAvance: "0",
};

export function AccionesPendientesPanel({ area, indicadores, puedeEditar }: { area: Area; indicadores: Indicator[]; puedeEditar: boolean }) {
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [form, setForm] = useState<FormularioAccion>(FORM_VACIO);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroResponsable, setFiltroResponsable] = useState("");
  const [expandidoId, setExpandidoId] = useState<number | null>(null);
  const [nuevoComentario, setNuevoComentario] = useState("");
  const [nuevaSubtareaTitulo, setNuevaSubtareaTitulo] = useState("");
  const [nuevaSubtareaFecha, setNuevaSubtareaFecha] = useState("");
  const [creandoSubtarea, setCreandoSubtarea] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  function cargar() {
    api
      .get<Action[]>("/acciones", { params: { area, estado: filtroEstado || undefined, responsable: filtroResponsable || undefined } })
      .then((res) => setAcciones(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(cargar, [area, filtroEstado, filtroResponsable]);

  function editar(accion: Action) {
    setEditandoId(accion.id);
    setForm({
      titulo: accion.titulo,
      descripcion: accion.descripcion ?? "",
      indicatorId: accion.indicatorId === null ? "" : String(accion.indicatorId),
      responsable: accion.responsable,
      fechaCompromiso: isoAFechaInput(accion.fechaCompromiso),
      estado: accion.estado,
      pctAvance: String(accion.pctAvance),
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
    try {
      if (editandoId) {
        await api.put(`/acciones/${editandoId}`, {
          titulo: form.titulo,
          descripcion: form.descripcion || null,
          indicatorId: form.indicatorId === "" ? null : Number(form.indicatorId),
          responsable: form.responsable,
          fechaCompromiso: fechaInputAIso(form.fechaCompromiso),
          estado: form.estado,
          pctAvance: Number(form.pctAvance),
        });
        setExito("Acción actualizada.");
      } else {
        await api.post("/acciones", {
          titulo: form.titulo,
          descripcion: form.descripcion || undefined,
          area,
          indicatorId: form.indicatorId === "" ? null : Number(form.indicatorId),
          responsable: form.responsable,
          fechaCompromiso: fechaInputAIso(form.fechaCompromiso),
          estado: form.estado,
          pctAvance: Number(form.pctAvance),
        });
        setExito("Acción creada.");
      }
      cancelar();
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function comentar(accionId: number) {
    if (!nuevoComentario.trim()) return;
    setError("");
    try {
      await api.post(`/acciones/${accionId}/comentarios`, { comentario: nuevoComentario });
      setNuevoComentario("");
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function crearSubtarea(accionId: number) {
    // Crear una subtarea implica varios round-trips al servidor (crear, recalcular %
    // avance, auditoría, releer la acción) — sin este guard, agregar una segunda subtarea
    // antes de que la primera responda lee el título/fecha de ANTES de limpiarse (bug real
    // detectado: la segunda heredaba la fecha de la primera).
    if (!nuevaSubtareaTitulo.trim() || creandoSubtarea) return;
    setError("");
    setCreandoSubtarea(true);
    try {
      await api.post(`/acciones/${accionId}/subtareas`, {
        titulo: nuevaSubtareaTitulo,
        fecha: nuevaSubtareaFecha ? fechaInputAIso(nuevaSubtareaFecha) : null,
      });
      setNuevaSubtareaTitulo("");
      setNuevaSubtareaFecha("");
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCreandoSubtarea(false);
    }
  }

  async function alternarSubtarea(accionId: number, subtareaId: number, completada: boolean) {
    setError("");
    try {
      await api.put(`/acciones/${accionId}/subtareas/${subtareaId}`, { completada: !completada });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function eliminarSubtarea(accionId: number, subtareaId: number) {
    setError("");
    try {
      await api.delete(`/acciones/${accionId}/subtareas/${subtareaId}`);
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 14 }}>
        <h3 className="titulo-icono" style={{ margin: 0 }}>
          Acciones pendientes
        </h3>
        {puedeEditar && (
          <button className="btn" style={{ background: "#174B82", color: "#fff" }} onClick={() => (mostrarForm ? cancelar() : setMostrarForm(true))}>
            {mostrarForm ? "Cancelar" : "+ Nueva acción"}
          </button>
        )}
      </div>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
      {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

      {mostrarForm && puedeEditar && (
        <form onSubmit={guardar} className="fk-card">
          <div className="form-grid">
            <div className="field">
              <label>Título</label>
              <input required value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
            </div>
            <div className="field">
              <label>Responsable</label>
              <input required value={form.responsable} onChange={(e) => setForm({ ...form, responsable: e.target.value })} />
            </div>
            <div className="field">
              <label>Indicador relacionado (opcional)</label>
              <select value={form.indicatorId} onChange={(e) => setForm({ ...form, indicatorId: e.target.value })}>
                <option value="">— Ninguno —</option>
                {indicadores.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Fecha compromiso</label>
              <input required type="date" value={form.fechaCompromiso} onChange={(e) => setForm({ ...form, fechaCompromiso: e.target.value })} />
            </div>
            <div className="field">
              <label>Estado</label>
              <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value as EstadoAccion })}>
                {ESTADOS_ACCION.map((est) => (
                  <option key={est} value={est}>
                    {ESTADOS_ACCION_LABEL[est]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>% Avance</label>
              <input required type="number" min="0" max="100" value={form.pctAvance} onChange={(e) => setForm({ ...form, pctAvance: e.target.value })} />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Descripción</label>
              <textarea rows={2} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
            </div>
          </div>
          <div className="field" style={{ marginTop: 16 }}>
            <button type="submit" className="btn" style={{ background: "#174B82", color: "#fff" }}>
              {editandoId ? "Guardar cambios" : "Crear acción"}
            </button>
          </div>
        </form>
      )}

      <div className="fk-card" style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          {ESTADOS_ACCION.map((est) => (
            <option key={est} value={est}>
              {ESTADOS_ACCION_LABEL[est]}
            </option>
          ))}
        </select>
        <input placeholder="Buscar por responsable..." value={filtroResponsable} onChange={(e) => setFiltroResponsable(e.target.value)} />
      </div>

      {acciones.length === 0 ? (
        <div className="fk-card">
          <p className="text-muted">No hay acciones registradas con estos filtros.</p>
        </div>
      ) : (
        acciones.map((accion) => (
          <div className="fk-card" key={accion.id}>
            <div className="flex-between">
              <div>
                <p style={{ fontWeight: 600, margin: "0 0 4px" }}>{accion.titulo}</p>
                <p className="text-muted" style={{ margin: 0, fontSize: "0.82rem" }}>
                  Responsable: {accion.responsable} · Compromiso: {formatoFecha(accion.fechaCompromiso)} · Avance: {accion.pctAvance}%
                  {accion.subtareas.length > 0 &&
                    ` (${accion.subtareas.filter((s) => s.completada).length}/${accion.subtareas.length} subtareas)`}
                </p>
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span className={`fk-badge-estado fk-badge-estado-${accion.estado.toLowerCase()}`}>{ESTADOS_ACCION_LABEL[accion.estado]}</span>
                {accion.vencida && <span className="fk-badge-vencida">Vencida</span>}
              </div>
            </div>
            {accion.descripcion && <p style={{ marginTop: 10, fontSize: "0.88rem" }}>{accion.descripcion}</p>}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              {puedeEditar && (
                <button className="btn btn-secondary" onClick={() => editar(accion)}>
                  Editar
                </button>
              )}
              <button className="btn btn-secondary" onClick={() => setExpandidoId(expandidoId === accion.id ? null : accion.id)}>
                Subtareas ({accion.subtareas.filter((s) => s.completada).length}/{accion.subtareas.length}) · Comentarios ({accion.comentarios.length})
              </button>
            </div>
            {expandidoId === accion.id && (
              <div style={{ marginTop: 14, borderTop: "1px solid var(--fk-gray)", paddingTop: 12 }}>
                <p style={{ margin: "0 0 8px", fontWeight: 600, fontSize: "0.85rem" }}>Subtareas</p>
                {accion.subtareas.length === 0 && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Todavía no hay subtareas.</p>}
                {accion.subtareas.map((s) => (
                  <div key={s.id} className="fk-subtarea-fila">
                    <label>
                      <input
                        type="checkbox"
                        checked={s.completada}
                        disabled={!puedeEditar}
                        onChange={() => alternarSubtarea(accion.id, s.id, s.completada)}
                      />
                      <span className={s.completada ? "fk-subtarea-completada" : undefined}>{s.titulo}</span>
                    </label>
                    {s.fecha && <span className="text-muted fk-subtarea-fecha">{formatoFecha(s.fecha)}</span>}
                    {puedeEditar && (
                      <button className="fk-subtarea-borrar" title="Eliminar subtarea" onClick={() => eliminarSubtarea(accion.id, s.id)}>
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {puedeEditar && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10, marginBottom: 18 }}>
                    <input
                      style={{ flex: 1 }}
                      placeholder="Nueva subtarea..."
                      value={nuevaSubtareaTitulo}
                      disabled={creandoSubtarea}
                      onChange={(e) => setNuevaSubtareaTitulo(e.target.value)}
                    />
                    <input
                      type="date"
                      value={nuevaSubtareaFecha}
                      disabled={creandoSubtarea}
                      onChange={(e) => setNuevaSubtareaFecha(e.target.value)}
                    />
                    <button className="btn btn-secondary" disabled={creandoSubtarea} onClick={() => crearSubtarea(accion.id)}>
                      {creandoSubtarea ? "Agregando..." : "Agregar"}
                    </button>
                  </div>
                )}

                <p style={{ margin: "0 0 8px", fontWeight: 600, fontSize: "0.85rem", borderTop: "1px solid var(--fk-gray)", paddingTop: 12 }}>
                  Comentarios
                </p>
                {accion.comentarios.length === 0 && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Todavía no hay comentarios.</p>}
                {accion.comentarios.map((c) => (
                  <div key={c.id} style={{ marginBottom: 10 }}>
                    <p style={{ margin: 0, fontSize: "0.85rem" }}>
                      <strong>{c.autorNombre}</strong>{" "}
                      <span className="text-muted">{formatoFecha(c.fecha)}</span>
                    </p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.88rem" }}>{c.comentario}</p>
                  </div>
                ))}
                {puedeEditar && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <input
                      style={{ flex: 1 }}
                      placeholder="Escribe un comentario..."
                      value={nuevoComentario}
                      onChange={(e) => setNuevoComentario(e.target.value)}
                    />
                    <button className="btn btn-secondary" onClick={() => comentar(accion.id)}>
                      Comentar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
