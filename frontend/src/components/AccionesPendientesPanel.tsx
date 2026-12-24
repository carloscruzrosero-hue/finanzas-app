import { useEffect, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import { api, mensajeError } from "../services/api";
import { Alerta } from "./Alerta";
import { IconoDependencia } from "./IconosFukutsu";
import { ESTADOS_ACCION, ESTADOS_ACCION_LABEL } from "../types/fukutsu";
import type {
  Action,
  ActionSubtask,
  Area,
  AreaCatalogo,
  DependenciaAccion,
  EstadoAccion,
  Indicator,
  UsuarioResponsable,
} from "../types/fukutsu";
import { fechaInputAIso, formatoFecha, isoAFechaInput } from "../utils/formato";

interface FormularioAccion {
  titulo: string;
  descripcion: string;
  indicatorId: string;
  responsable: string;
  fechaCompromiso: string;
  estado: EstadoAccion;
  pctAvance: string;
  dependencias: DependenciaAccion[];
}

interface SubtareaEnEdicion {
  id: number;
  titulo: string;
  fecha: string;
}

const FORM_VACIO: FormularioAccion = {
  titulo: "",
  descripcion: "",
  indicatorId: "",
  responsable: "",
  fechaCompromiso: "",
  estado: "ABIERTA",
  pctAvance: "0",
  dependencias: [],
};

const DEPENDENCIA_VACIA: DependenciaAccion = { persona: "", area: "" };

function ListaDependencias({ dependencias }: { dependencias: DependenciaAccion[] }) {
  return (
    <>
      {dependencias.map((d, i) => (
        <p className="fk-dependencia-linea" key={i}>
          <IconoDependencia size={14} />
          <span>
            Depende de <strong>{d.persona}</strong>
            {d.area && <> · {d.area}</>}
          </span>
        </p>
      ))}
    </>
  );
}

// Kanban: las columnas de acciones bloqueadas y cerradas se muestran por defecto con
// tarjetas de una sola línea, para que el tablero no se alargue a medida que se cierran
// acciones. Cada columna se puede abrir o minimizar, y la elección se recuerda en este
// navegador.
const CLAVE_COLUMNAS_COMPACTAS = "fukutsu.kanban.columnasCompactas";
const COLUMNAS_COMPACTAS_POR_DEFECTO: EstadoAccion[] = ["BLOQUEADA", "CERRADA"];

function leerColumnasCompactas(): EstadoAccion[] {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(CLAVE_COLUMNAS_COMPACTAS) ?? "null");
    if (Array.isArray(guardado)) return guardado.filter((e): e is EstadoAccion => ESTADOS_ACCION.includes(e));
  } catch {
    // valor corrupto: se usan los valores por defecto
  }
  return COLUMNAS_COMPACTAS_POR_DEFECTO;
}

function fechaOTexto(fecha: string | null): string {
  return fecha ? formatoFecha(fecha) : "Sin fecha";
}

export function AccionesPendientesPanel({
  area,
  indicadores,
  puedeEditar,
}: {
  area: Area;
  indicadores: Indicator[];
  puedeEditar: boolean;
}) {
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [form, setForm] = useState<FormularioAccion>(FORM_VACIO);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroResponsable, setFiltroResponsable] = useState("");
  const [detalleId, setDetalleId] = useState<number | null>(null);
  const [responsables, setResponsables] = useState<UsuarioResponsable[]>([]);
  const [paletaAreas, setPaletaAreas] = useState<AreaCatalogo[]>([]);
  const [subtareaEnEdicion, setSubtareaEnEdicion] = useState<SubtareaEnEdicion | null>(null);
  const [guardandoSubtarea, setGuardandoSubtarea] = useState(false);
  const [nuevoComentario, setNuevoComentario] = useState("");
  const [nuevaSubtareaTitulo, setNuevaSubtareaTitulo] = useState("");
  const [nuevaSubtareaFecha, setNuevaSubtareaFecha] = useState("");
  const [creandoSubtarea, setCreandoSubtarea] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [vista, setVista] = useState<"lista" | "kanban">("lista");
  const [arrastrandoId, setArrastrandoId] = useState<number | null>(null);
  const [columnasCompactas, setColumnasCompactas] = useState<EstadoAccion[]>(leerColumnasCompactas);
  const [columnaResaltada, setColumnaResaltada] = useState<EstadoAccion | null>(null);

  function cargar() {
    api
      .get<Action[]>("/acciones", {
        params: { area, estado: filtroEstado || undefined, responsable: filtroResponsable || undefined },
      })
      .then((res) => setAcciones(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(cargar, [area, filtroEstado, filtroResponsable]);

  useEffect(() => {
    api
      .get<UsuarioResponsable[]>("/acciones/responsables")
      .then((res) => setResponsables(res.data))
      .catch((err) => setError(mensajeError(err)));
    api
      .get<AreaCatalogo[]>("/areas-catalogo")
      .then((res) => setPaletaAreas(res.data))
      .catch((err) => setError(mensajeError(err)));
  }, []);

  // Cerrar con Escape el modal que esté abierto (detalle o formulario).
  useEffect(() => {
    if (detalleId === null && !mostrarForm) return;
    function alPresionar(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (detalleId !== null) cerrarDetalle();
      else cancelar();
    }
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  });

  function abrirDetalle(accionId: number) {
    setNuevoComentario("");
    setNuevaSubtareaTitulo("");
    setNuevaSubtareaFecha("");
    setSubtareaEnEdicion(null);
    setDetalleId(accionId);
  }

  function cerrarDetalle() {
    setDetalleId(null);
    setSubtareaEnEdicion(null);
  }

  function editar(accion: Action) {
    setEditandoId(accion.id);
    setForm({
      titulo: accion.titulo,
      descripcion: accion.descripcion ?? "",
      indicatorId: accion.indicatorId === null ? "" : String(accion.indicatorId),
      responsable: accion.responsable,
      fechaCompromiso: accion.fechaCompromiso ? isoAFechaInput(accion.fechaCompromiso) : "",
      estado: accion.estado,
      pctAvance: String(accion.pctAvance),
      dependencias: accion.dependencias.map((d) => ({ ...d })),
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
    // Filas totalmente vacías se ignoran (el usuario agregó una y no la usó); una fila a
    // medias sí es un error, para no guardar una dependencia sin persona o sin área.
    const dependencias = form.dependencias
      .map((d) => ({ persona: d.persona.trim(), area: d.area.trim() }))
      .filter((d) => d.persona !== "" || d.area !== "");
    if (dependencias.some((d) => d.persona === "" || d.area === "")) {
      setError("Cada dependencia necesita el nombre de la persona y su área.");
      return;
    }
    try {
      if (editandoId) {
        await api.put(`/acciones/${editandoId}`, {
          titulo: form.titulo,
          descripcion: form.descripcion || null,
          indicatorId: form.indicatorId === "" ? null : Number(form.indicatorId),
          responsable: form.responsable,
          fechaCompromiso: form.fechaCompromiso ? fechaInputAIso(form.fechaCompromiso) : null,
          estado: form.estado,
          pctAvance: Number(form.pctAvance),
          dependencias,
        });
        setExito("Acción actualizada.");
      } else {
        await api.post("/acciones", {
          titulo: form.titulo,
          descripcion: form.descripcion || undefined,
          area,
          indicatorId: form.indicatorId === "" ? null : Number(form.indicatorId),
          responsable: form.responsable,
          fechaCompromiso: form.fechaCompromiso ? fechaInputAIso(form.fechaCompromiso) : null,
          estado: form.estado,
          pctAvance: Number(form.pctAvance),
          dependencias,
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

  async function eliminarAccion(accion: Action) {
    const detalle =
      accion.subtareas.length > 0 || accion.comentarios.length > 0
        ? ` También se eliminarán sus ${accion.subtareas.length} subtarea(s) y ${accion.comentarios.length} comentario(s).`
        : "";
    if (!window.confirm(`¿Eliminar la acción "${accion.titulo}"? Esta acción no se puede deshacer.${detalle}`)) return;
    setError("");
    setExito("");
    try {
      await api.delete(`/acciones/${accion.id}`);
      if (detalleId === accion.id) cerrarDetalle();
      if (editandoId === accion.id) cancelar();
      setExito("Acción eliminada.");
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  function editarSubtarea(s: ActionSubtask) {
    setSubtareaEnEdicion({ id: s.id, titulo: s.titulo, fecha: s.fecha ? isoAFechaInput(s.fecha) : "" });
  }

  async function guardarSubtarea(accionId: number) {
    if (!subtareaEnEdicion || !subtareaEnEdicion.titulo.trim() || guardandoSubtarea) return;
    setError("");
    setGuardandoSubtarea(true);
    try {
      await api.put(`/acciones/${accionId}/subtareas/${subtareaEnEdicion.id}`, {
        titulo: subtareaEnEdicion.titulo.trim(),
        fecha: subtareaEnEdicion.fecha ? fechaInputAIso(subtareaEnEdicion.fecha) : null,
      });
      setSubtareaEnEdicion(null);
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardandoSubtarea(false);
    }
  }

  function actualizarDependencia(indice: number, cambios: Partial<DependenciaAccion>) {
    setForm({ ...form, dependencias: form.dependencias.map((d, i) => (i === indice ? { ...d, ...cambios } : d)) });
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

  function alternarColumnaCompacta(estado: EstadoAccion) {
    const nuevas = columnasCompactas.includes(estado) ? columnasCompactas.filter((e) => e !== estado) : [...columnasCompactas, estado];
    setColumnasCompactas(nuevas);
    localStorage.setItem(CLAVE_COLUMNAS_COMPACTAS, JSON.stringify(nuevas));
  }

  function iniciarArrastre(e: DragEvent<HTMLDivElement>, accionId: number) {
    e.dataTransfer.setData("text/plain", String(accionId));
    e.dataTransfer.effectAllowed = "move";
    setArrastrandoId(accionId);
  }

  async function soltarEnColumna(e: DragEvent<HTMLDivElement>, estado: EstadoAccion) {
    e.preventDefault();
    setColumnaResaltada(null);
    const idTexto = e.dataTransfer.getData("text/plain");
    const accionId = Number(idTexto);
    setArrastrandoId(null);
    const accion = acciones.find((a) => a.id === accionId);
    if (!accion || accion.estado === estado) return;
    setError("");
    try {
      await api.put(`/acciones/${accionId}`, { estado });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  const detalleAccion = detalleId === null ? undefined : acciones.find((a) => a.id === detalleId);

  // Compartido entre la vista de lista (se renderiza bajo cada tarjeta) y la vista Kanban
  // (se renderiza una sola vez, bajo el tablero, para la tarjeta clickeada).
  function renderDetalle(accion: Action) {
    return (
      <div>
        <p className="text-muted" style={{ margin: "0 0 4px", fontSize: "0.82rem" }}>
          Responsable: {accion.responsable} · Compromiso: {fechaOTexto(accion.fechaCompromiso)} · Avance:{" "}
          {accion.pctAvance}%
        </p>
        <ListaDependencias dependencias={accion.dependencias} />
        {accion.descripcion && <p style={{ margin: "10px 0 0", fontSize: "0.88rem" }}>{accion.descripcion}</p>}
        <p
          style={{
            margin: "14px 0 8px",
            fontWeight: 600,
            fontSize: "0.85rem",
            borderTop: "1px solid var(--fk-gray)",
            paddingTop: 12,
          }}
        >
          Subtareas
        </p>
        {accion.subtareas.length === 0 && (
          <p className="text-muted" style={{ fontSize: "0.85rem" }}>
            Todavía no hay subtareas.
          </p>
        )}
        {accion.subtareas.map((s) =>
          subtareaEnEdicion?.id === s.id ? (
            <form
              key={s.id}
              className="fk-subtarea-edicion"
              onSubmit={(e) => {
                e.preventDefault();
                guardarSubtarea(accion.id);
              }}
            >
              <input
                autoFocus
                required
                style={{ flex: 1 }}
                value={subtareaEnEdicion.titulo}
                disabled={guardandoSubtarea}
                onChange={(e) => setSubtareaEnEdicion({ ...subtareaEnEdicion, titulo: e.target.value })}
              />
              <input
                type="date"
                value={subtareaEnEdicion.fecha}
                disabled={guardandoSubtarea}
                onChange={(e) => setSubtareaEnEdicion({ ...subtareaEnEdicion, fecha: e.target.value })}
              />
              <button type="submit" className="btn btn-secondary" disabled={guardandoSubtarea}>
                {guardandoSubtarea ? "Guardando..." : "Guardar"}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={guardandoSubtarea}
                onClick={() => setSubtareaEnEdicion(null)}
              >
                Cancelar
              </button>
            </form>
          ) : (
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
                <button className="fk-subtarea-accion" title="Editar subtarea" onClick={() => editarSubtarea(s)}>
                  Editar
                </button>
              )}
              {puedeEditar && (
                <button
                  className="fk-subtarea-borrar"
                  title="Eliminar subtarea"
                  onClick={() => eliminarSubtarea(accion.id, s.id)}
                >
                  ×
                </button>
              )}
            </div>
          )
        )}
        {puedeEditar && (
          <form
            style={{ display: "flex", gap: 8, marginTop: 10, marginBottom: 18, flexWrap: "wrap" }}
            onSubmit={(e) => {
              e.preventDefault();
              crearSubtarea(accion.id);
            }}
          >
            <input
              style={{ flex: 1, minWidth: 160 }}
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
            <button type="submit" className="btn btn-secondary" disabled={creandoSubtarea}>
              {creandoSubtarea ? "Agregando..." : "Agregar"}
            </button>
          </form>
        )}

        <p
          style={{
            margin: "0 0 8px",
            fontWeight: 600,
            fontSize: "0.85rem",
            borderTop: "1px solid var(--fk-gray)",
            paddingTop: 12,
          }}
        >
          Comentarios
        </p>
        {accion.comentarios.length === 0 && (
          <p className="text-muted" style={{ fontSize: "0.85rem" }}>
            Todavía no hay comentarios.
          </p>
        )}
        {accion.comentarios.map((c) => (
          <div key={c.id} style={{ marginBottom: 10 }}>
            <p style={{ margin: 0, fontSize: "0.85rem" }}>
              <strong>{c.autorNombre}</strong> <span className="text-muted">{formatoFecha(c.fecha)}</span>
            </p>
            <p style={{ margin: "2px 0 0", fontSize: "0.88rem" }}>{c.comentario}</p>
          </div>
        ))}
        {puedeEditar && (
          <form
            style={{ display: "flex", gap: 8, marginTop: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              comentar(accion.id);
            }}
          >
            <input
              style={{ flex: 1 }}
              placeholder="Escribe un comentario..."
              value={nuevoComentario}
              onChange={(e) => setNuevoComentario(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              Comentar
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 14 }}>
        <h3 className="titulo-icono" style={{ margin: 0 }}>
          Acciones pendientes
        </h3>
        <div style={{ display: "flex", gap: 8 }}>
          <div className="fk-vista-toggle">
            <button type="button" className={vista === "lista" ? "active" : ""} onClick={() => setVista("lista")}>
              Lista
            </button>
            <button type="button" className={vista === "kanban" ? "active" : ""} onClick={() => setVista("kanban")}>
              Kanban
            </button>
          </div>
          {puedeEditar && (
            <button
              className="btn"
              style={{ background: "#0062CE", color: "#fff" }}
              onClick={() => {
                setEditandoId(null);
                setForm(FORM_VACIO);
                setMostrarForm(true);
              }}
            >
              + Nueva acción
            </button>
          )}
        </div>
      </div>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
      {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

      {mostrarForm && puedeEditar && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && cancelar()}>
          <div className="fk-modal fk-modal-ancho" role="dialog" aria-modal="true">
            <div className="fk-modal-header">
              <h3>{editandoId ? "Editar acción" : "Nueva acción"}</h3>
              <button type="button" className="fk-modal-cerrar" title="Cerrar" onClick={cancelar}>
                ×
              </button>
            </div>
            <form onSubmit={guardar} className="fk-modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Título</label>
                  <input required value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
                </div>
                <div className="field">
                  <label>Responsable</label>
                  <select
                    required
                    value={form.responsable}
                    onChange={(e) => setForm({ ...form, responsable: e.target.value })}
                  >
                    <option value="">— Seleccione un usuario —</option>
                    {responsables.map((u) => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre}
                      </option>
                    ))}
                    {/* Acción antigua con un responsable escrito a mano o ya desactivado: se
                    muestra para no perderlo al editar, pero no se ofrece para acciones nuevas. */}
                    {form.responsable && !responsables.some((u) => u.nombre === form.responsable) && (
                      <option value={form.responsable}>{form.responsable} (no registrado)</option>
                    )}
                  </select>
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
                  <label>Fecha compromiso (opcional)</label>
                  <input
                    type="date"
                    value={form.fechaCompromiso}
                    onChange={(e) => setForm({ ...form, fechaCompromiso: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Estado</label>
                  <select
                    value={form.estado}
                    onChange={(e) => setForm({ ...form, estado: e.target.value as EstadoAccion })}
                  >
                    {ESTADOS_ACCION.map((est) => (
                      <option key={est} value={est}>
                        {ESTADOS_ACCION_LABEL[est]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>% Avance</label>
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    value={form.pctAvance}
                    onChange={(e) => setForm({ ...form, pctAvance: e.target.value })}
                  />
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label>Dependencias (persona y área de quien depende la acción)</label>
                  {form.dependencias.length === 0 && (
                    <p className="text-muted" style={{ margin: "2px 0 6px", fontSize: "0.82rem" }}>
                      Sin dependencias.
                    </p>
                  )}
                  {form.dependencias.map((d, i) => (
                    <div className="fk-dependencia-fila" key={i}>
                      <input
                        placeholder="Nombre de la persona"
                        value={d.persona}
                        onChange={(e) => actualizarDependencia(i, { persona: e.target.value })}
                      />
                      <select value={d.area} onChange={(e) => actualizarDependencia(i, { area: e.target.value })}>
                        <option value="">Área de la que depende…</option>
                        {/* Un área escrita a mano antes de existir la paleta se conserva como opción. */}
                        {d.area && !paletaAreas.some((a) => a.nombre === d.area) && <option value={d.area}>{d.area} (fuera de la paleta)</option>}
                        {paletaAreas.map((a) => (
                          <option key={a.id} value={a.nombre}>
                            {a.nombre}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="fk-subtarea-borrar"
                        title="Quitar dependencia"
                        onClick={() => setForm({ ...form, dependencias: form.dependencias.filter((_, j) => j !== i) })}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ marginTop: 4 }}
                      onClick={() =>
                        setForm({ ...form, dependencias: [...form.dependencias, { ...DEPENDENCIA_VACIA }] })
                      }
                    >
                      + Agregar dependencia
                    </button>
                  </div>
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label>Descripción</label>
                  <textarea
                    rows={2}
                    value={form.descripcion}
                    onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                <button type="submit" className="btn" style={{ background: "#0062CE", color: "#fff" }}>
                  {editandoId ? "Guardar cambios" : "Crear acción"}
                </button>
                <button type="button" className="btn btn-secondary" onClick={cancelar}>
                  Cancelar
                </button>
                {editandoId !== null &&
                  (() => {
                    const accionEditada = acciones.find((a) => a.id === editandoId);
                    return accionEditada ? (
                      <button type="button" className="btn btn-danger" style={{ marginLeft: "auto" }} onClick={() => eliminarAccion(accionEditada)}>
                        Eliminar acción
                      </button>
                    ) : null;
                  })()}
              </div>
            </form>
          </div>
        </div>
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
        <input
          placeholder="Buscar por responsable..."
          value={filtroResponsable}
          onChange={(e) => setFiltroResponsable(e.target.value)}
        />
      </div>

      {acciones.length === 0 ? (
        <div className="fk-card">
          <p className="text-muted">No hay acciones registradas con estos filtros.</p>
        </div>
      ) : vista === "lista" ? (
        acciones.map((accion) => (
          <div className="fk-card" key={accion.id}>
            <div className="flex-between">
              <div>
                <p style={{ fontWeight: 600, margin: "0 0 4px" }}>{accion.titulo}</p>
                <p className="text-muted" style={{ margin: 0, fontSize: "0.82rem" }}>
                  Responsable: {accion.responsable} · Compromiso: {fechaOTexto(accion.fechaCompromiso)} · Avance:{" "}
                  {accion.pctAvance}%
                  {accion.subtareas.length > 0 &&
                    ` (${accion.subtareas.filter((s) => s.completada).length}/${accion.subtareas.length} subtareas)`}
                </p>
                <ListaDependencias dependencias={accion.dependencias} />
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <span className={`fk-badge-estado fk-badge-estado-${accion.estado.toLowerCase()}`}>
                  {ESTADOS_ACCION_LABEL[accion.estado]}
                </span>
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
              {puedeEditar && (
                <button className="btn btn-danger" onClick={() => eliminarAccion(accion)}>
                  Eliminar
                </button>
              )}
              <button className="btn btn-secondary" onClick={() => abrirDetalle(accion.id)}>
                Subtareas ({accion.subtareas.filter((s) => s.completada).length}/{accion.subtareas.length}) ·
                Comentarios ({accion.comentarios.length})
              </button>
            </div>
          </div>
        ))
      ) : (
        <div>
          <div className="fk-kanban">
            {ESTADOS_ACCION.map((est) => (
              <div
                key={est}
                className={`fk-kanban-columna ${columnaResaltada === est ? "drag-over" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (columnaResaltada !== est) setColumnaResaltada(est);
                }}
                onDragLeave={() => setColumnaResaltada((c) => (c === est ? null : c))}
                onDrop={(e) => soltarEnColumna(e, est)}
              >
                <div className="fk-kanban-columna-encabezado">
                  <p className="fk-kanban-columna-titulo">
                    {ESTADOS_ACCION_LABEL[est]} ({acciones.filter((a) => a.estado === est).length})
                  </p>
                  {acciones.some((a) => a.estado === est) && (
                    <button
                      type="button"
                      className="fk-kanban-toggle"
                      title={columnasCompactas.includes(est) ? "Mostrar las tarjetas completas" : "Mostrar las tarjetas en una línea"}
                      onClick={() => alternarColumnaCompacta(est)}
                    >
                      {columnasCompactas.includes(est) ? "Abrir" : "Minimizar"}
                    </button>
                  )}
                </div>
                {acciones
                  .filter((a) => a.estado === est)
                  .map((accion) =>
                    columnasCompactas.includes(est) ? (
                      <div
                        key={accion.id}
                        className={`fk-kanban-tarjeta fk-kanban-tarjeta-compacta ${arrastrandoId === accion.id ? "dragging" : ""}`}
                        draggable={puedeEditar}
                        onDragStart={(e) => iniciarArrastre(e, accion.id)}
                        onDragEnd={() => setArrastrandoId(null)}
                        onClick={() => abrirDetalle(accion.id)}
                        title={`${accion.titulo} — ${accion.responsable}`}
                      >
                        {accion.vencida && <span className="fk-kanban-punto-vencida" title="Vencida" />}
                        <span className="fk-kanban-compacta-titulo">{accion.titulo}</span>
                        <span className="fk-kanban-compacta-meta">{accion.responsable}</span>
                      </div>
                    ) : (
                    <div
                      key={accion.id}
                      className={`fk-kanban-tarjeta ${arrastrandoId === accion.id ? "dragging" : ""}`}
                      draggable={puedeEditar}
                      onDragStart={(e) => iniciarArrastre(e, accion.id)}
                      onDragEnd={() => setArrastrandoId(null)}
                      onClick={() => abrirDetalle(accion.id)}
                    >
                      <p className="fk-kanban-tarjeta-titulo">{accion.titulo}</p>
                      <p className="fk-kanban-tarjeta-meta">
                        {accion.responsable} · {fechaOTexto(accion.fechaCompromiso)}
                      </p>
                      {accion.subtareas.length > 0 && (
                        <p className="fk-kanban-tarjeta-meta">
                          {accion.subtareas.filter((s) => s.completada).length}/{accion.subtareas.length} subtareas
                        </p>
                      )}
                      <ListaDependencias dependencias={accion.dependencias} />
                      {accion.vencida && <span className="fk-badge-vencida">Vencida</span>}
                      {puedeEditar && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ marginTop: 8 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            editar(accion);
                          }}
                        >
                          Editar
                        </button>
                      )}
                    </div>
                    )
                  )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detalle de la acción (subtareas + comentarios) en un modal, compartido entre la
          vista de lista y la Kanban, para no tener que bajar hasta el final del tablero. */}
      {detalleAccion && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && cerrarDetalle()}>
          <div className="fk-modal fk-modal-ancho" role="dialog" aria-modal="true">
            <div className="fk-modal-header">
              <h3>{detalleAccion.titulo}</h3>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {puedeEditar && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      cerrarDetalle();
                      editar(detalleAccion);
                    }}
                  >
                    Editar acción
                  </button>
                )}
                {puedeEditar && (
                  <button type="button" className="btn btn-danger" onClick={() => eliminarAccion(detalleAccion)}>
                    Eliminar
                  </button>
                )}
                <button type="button" className="fk-modal-cerrar" title="Cerrar" onClick={cerrarDetalle}>
                  ×
                </button>
              </div>
            </div>
            <div className="fk-modal-body">{renderDetalle(detalleAccion)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
