import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { api, mensajeError } from "../services/api";
import { Alerta } from "./Alerta";
import {
  AREAS_LABEL,
  ESTADOS_ACCION_LABEL,
  ESTADOS_RIESGO,
  ESTADOS_RIESGO_LABEL,
  IMPACTOS_RIESGO,
  IMPACTO_LABEL,
  NIVEL_RIESGO_LABEL,
  PROBABILIDADES_RIESGO,
  PROBABILIDAD_LABEL,
  TIPOS_RIESGO,
  TIPO_RIESGO_LABEL,
} from "../types/fukutsu";
import type {
  Action,
  Area,
  AreaCatalogo,
  EstadoRiesgo,
  ImpactoRiesgo,
  ProbabilidadRiesgo,
  Riesgo,
  TipoRiesgo,
  UsuarioResponsable,
} from "../types/fukutsu";
import { formatoFecha } from "../utils/formato";

interface FormularioRiesgo {
  tipo: TipoRiesgo;
  titulo: string;
  descripcion: string;
  areaRelacionadaId: string;
  probabilidad: ProbabilidadRiesgo;
  impacto: ImpactoRiesgo;
  estado: EstadoRiesgo;
  responsable: string;
  accionIds: number[];
}

const FORM_VACIO: FormularioRiesgo = {
  tipo: "RIESGO",
  titulo: "",
  descripcion: "",
  areaRelacionadaId: "",
  probabilidad: "MEDIA",
  impacto: "MEDIO",
  estado: "ABIERTO",
  responsable: "",
  accionIds: [],
};

export function BadgeTipoRiesgo({ tipo }: { tipo: TipoRiesgo }) {
  return <span className={`fk-badge-estado fk-badge-tipo-${tipo === "AUDITORIA" ? "auditoria" : "riesgo"}`}>{TIPO_RIESGO_LABEL[tipo] ?? "Riesgo"}</span>;
}

export function BadgeNivelRiesgo({ nivel }: { nivel: Riesgo["nivel"] }) {
  return <span className={`fk-badge-nivel fk-badge-nivel-${nivel.toLowerCase()}`}>Nivel {NIVEL_RIESGO_LABEL[nivel]}</span>;
}

export function BadgeEstadoRiesgo({ estado }: { estado: EstadoRiesgo }) {
  return <span className={`fk-badge-estado fk-badge-riesgo-${estado.toLowerCase()}`}>{ESTADOS_RIESGO_LABEL[estado]}</span>;
}

export function ListaAccionesMitigacion({ riesgo }: { riesgo: Riesgo }) {
  if (riesgo.acciones.length === 0) {
    return <p className="text-muted fk-riesgo-sin-acciones">Sin acciones de mitigación vinculadas.</p>;
  }
  return (
    <ul className="fk-riesgo-acciones">
      {riesgo.acciones.map((a) => (
        <li key={a.id}>
          <span className="fk-riesgo-accion-titulo">{a.titulo}</span>
          <span className="fk-riesgo-accion-meta">
            {AREAS_LABEL[a.area] ?? a.area} · {a.responsable} · {ESTADOS_ACCION_LABEL[a.estado]} · {a.pctAvance}%
            {a.vencida && <span className="fk-badge-vencida" style={{ marginLeft: 6 }}>Vencida</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function RiesgosPanel({ area, puedeEditar }: { area: Area; puedeEditar: boolean }) {
  const [riesgos, setRiesgos] = useState<Riesgo[]>([]);
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [paletaAreas, setPaletaAreas] = useState<AreaCatalogo[]>([]);
  const [responsables, setResponsables] = useState<UsuarioResponsable[]>([]);
  const [filtroEstado, setFiltroEstado] = useState<"TODOS" | EstadoRiesgo>("TODOS");
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [form, setForm] = useState<FormularioRiesgo>(FORM_VACIO);
  const [busquedaAccion, setBusquedaAccion] = useState("");
  const [soloMiArea, setSoloMiArea] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  function cargarRiesgos() {
    api
      .get<Riesgo[]>("/riesgos", { params: { area } })
      .then((res) => setRiesgos(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(() => {
    cargarRiesgos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area]);

  useEffect(() => {
    api
      .get<Action[]>("/acciones")
      .then((res) => setAcciones(res.data))
      .catch((err) => setError(mensajeError(err)));
    api
      .get<AreaCatalogo[]>("/areas-catalogo")
      .then((res) => setPaletaAreas(res.data))
      .catch((err) => setError(mensajeError(err)));
    api
      .get<UsuarioResponsable[]>("/acciones/responsables")
      .then((res) => setResponsables(res.data))
      .catch((err) => setError(mensajeError(err)));
  }, []);

  useEffect(() => {
    if (!mostrarForm) return;
    function alPresionar(e: KeyboardEvent) {
      if (e.key === "Escape") cancelar();
    }
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  });

  const conteo = useMemo(() => {
    const c: Record<EstadoRiesgo, number> = { ABIERTO: 0, EN_MITIGACION: 0, CERRADO: 0 };
    riesgos.forEach((r) => c[r.estado]++);
    return c;
  }, [riesgos]);

  const visibles = riesgos.filter((r) => filtroEstado === "TODOS" || r.estado === filtroEstado);

  const accionesFiltradas = acciones.filter((a) => {
    if (form.accionIds.includes(a.id)) return true; // las ya vinculadas siempre visibles
    if (soloMiArea && a.area !== area) return false;
    const q = busquedaAccion.trim().toLowerCase();
    return !q || a.titulo.toLowerCase().includes(q) || a.responsable.toLowerCase().includes(q);
  });

  function nuevo() {
    setEditandoId(null);
    setForm(FORM_VACIO);
    setBusquedaAccion("");
    setSoloMiArea(true);
    setMostrarForm(true);
  }

  function editar(r: Riesgo) {
    setEditandoId(r.id);
    setForm({
      tipo: r.tipo ?? "RIESGO",
      titulo: r.titulo,
      descripcion: r.descripcion ?? "",
      areaRelacionadaId: r.areaRelacionadaId ? String(r.areaRelacionadaId) : "",
      probabilidad: r.probabilidad,
      impacto: r.impacto,
      estado: r.estado,
      responsable: r.responsable,
      accionIds: r.acciones.map((a) => a.id),
    });
    setBusquedaAccion("");
    setSoloMiArea(true);
    setMostrarForm(true);
  }

  function cancelar() {
    setMostrarForm(false);
    setEditandoId(null);
  }

  function alternarAccion(id: number) {
    setForm((f) => ({ ...f, accionIds: f.accionIds.includes(id) ? f.accionIds.filter((x) => x !== id) : [...f.accionIds, id] }));
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const cuerpo = {
      tipo: form.tipo,
      titulo: form.titulo,
      descripcion: form.descripcion.trim() || null,
      areaRelacionadaId: form.areaRelacionadaId ? Number(form.areaRelacionadaId) : null,
      probabilidad: form.probabilidad,
      impacto: form.impacto,
      estado: form.estado,
      responsable: form.responsable,
      accionIds: form.accionIds,
    };
    try {
      if (editandoId) await api.put(`/riesgos/${editandoId}`, cuerpo);
      else await api.post("/riesgos", { ...cuerpo, area });
      cancelar();
      cargarRiesgos();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function eliminar(r: Riesgo) {
    if (!window.confirm(`¿Eliminar "${r.titulo}"? Las acciones vinculadas no se borran.`)) return;
    try {
      await api.delete(`/riesgos/${r.id}`);
      cancelar();
      cargarRiesgos();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  const responsableFuera = form.responsable && !responsables.some((u) => u.nombre === form.responsable);
  const areaRelacionadaInactiva =
    editandoId && form.areaRelacionadaId && !paletaAreas.some((a) => String(a.id) === form.areaRelacionadaId)
      ? riesgos.find((r) => r.id === editandoId)?.areaRelacionada
      : null;

  return (
    <div>
      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}

      <div className="fk-card">
        <div className="flex-between" style={{ gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <div className="fk-riesgo-contadores">
            {(["TODOS", ...ESTADOS_RIESGO] as const).map((e) => (
              <button
                type="button"
                key={e}
                className={`fk-riesgo-contador ${filtroEstado === e ? "activo" : ""}`}
                onClick={() => setFiltroEstado(e)}
              >
                <span className="fk-riesgo-contador-valor">{e === "TODOS" ? riesgos.length : conteo[e]}</span>
                <span className="fk-riesgo-contador-label">{e === "TODOS" ? "Todos" : ESTADOS_RIESGO_LABEL[e]}</span>
              </button>
            ))}
          </div>
          {puedeEditar && (
            <button type="button" className="btn btn-primary" onClick={nuevo}>
              + Nuevo riesgo / auditoría
            </button>
          )}
        </div>

        {visibles.length === 0 ? (
          <p className="text-muted">{riesgos.length === 0 ? "Aún no hay riesgos ni hallazgos de auditoría registrados en esta área." : "No hay registros con ese estado."}</p>
        ) : (
          <div className="fk-riesgos-lista">
            {visibles.map((r) => (
              <div key={r.id} className={`fk-riesgo-card fk-riesgo-card-${r.nivel.toLowerCase()}`}>
                <div className="flex-between" style={{ gap: 8, alignItems: "flex-start" }}>
                  <div>
                    <p className="fk-riesgo-titulo">{r.titulo}</p>
                    <p className="fk-riesgo-meta">
                      Responsable: {r.responsable}
                      {r.areaRelacionada && <> · Área relacionada: {r.areaRelacionada.nombre}</>} · Probabilidad {PROBABILIDAD_LABEL[r.probabilidad]} · Impacto{" "}
                      {IMPACTO_LABEL[r.impacto]} · Identificado {formatoFecha(r.fechaIdentificacion)}
                      {r.fechaCierre && <> · Cerrado {formatoFecha(r.fechaCierre)}</>}
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                    <BadgeTipoRiesgo tipo={r.tipo} />
                    <BadgeNivelRiesgo nivel={r.nivel} />
                    <BadgeEstadoRiesgo estado={r.estado} />
                    {puedeEditar && (
                      <button type="button" className="btn btn-secondary" onClick={() => editar(r)}>
                        Editar
                      </button>
                    )}
                  </div>
                </div>
                {r.descripcion && <p className="fk-riesgo-descripcion">{r.descripcion}</p>}
                <p className="fk-riesgo-subtitulo">Mitigación ({r.acciones.length} acción(es))</p>
                <ListaAccionesMitigacion riesgo={r} />
              </div>
            ))}
          </div>
        )}
      </div>

      {mostrarForm && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && cancelar()}>
          <div className="fk-modal fk-modal-ancho" role="dialog" aria-modal="true">
            <div className="fk-modal-header">
              <h3>{editandoId ? "Editar riesgo / auditoría" : "Nuevo riesgo / auditoría"}</h3>
              <button type="button" className="fk-modal-cerrar" title="Cerrar" onClick={cancelar}>
                ×
              </button>
            </div>
            <form onSubmit={guardar} className="fk-modal-body">
              <div className="form-grid">
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label>Tipo</label>
                  <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoRiesgo })}>
                    {TIPOS_RIESGO.map((t) => (
                      <option key={t} value={t}>
                        {TIPO_RIESGO_LABEL[t]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label>{form.tipo === "AUDITORIA" ? "Hallazgo de auditoría" : "Riesgo"}</label>
                  <input required maxLength={200} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} />
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label>Descripción / causa</label>
                  <textarea rows={2} maxLength={2000} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
                </div>
                <div className="field">
                  <label>Responsable</label>
                  <select required value={form.responsable} onChange={(e) => setForm({ ...form, responsable: e.target.value })}>
                    <option value="">Seleccione…</option>
                    {responsableFuera && <option value={form.responsable}>{form.responsable} (no registrado)</option>}
                    {responsables.map((u) => (
                      <option key={u.id} value={u.nombre}>
                        {u.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Área relacionada</label>
                  <select value={form.areaRelacionadaId} onChange={(e) => setForm({ ...form, areaRelacionadaId: e.target.value })}>
                    <option value="">Ninguna</option>
                    {areaRelacionadaInactiva && <option value={String(areaRelacionadaInactiva.id)}>{areaRelacionadaInactiva.nombre} (inactiva)</option>}
                    {paletaAreas.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Probabilidad</label>
                  <select value={form.probabilidad} onChange={(e) => setForm({ ...form, probabilidad: e.target.value as ProbabilidadRiesgo })}>
                    {PROBABILIDADES_RIESGO.map((p) => (
                      <option key={p} value={p}>
                        {PROBABILIDAD_LABEL[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Impacto</label>
                  <select value={form.impacto} onChange={(e) => setForm({ ...form, impacto: e.target.value as ImpactoRiesgo })}>
                    {IMPACTOS_RIESGO.map((i) => (
                      <option key={i} value={i}>
                        {IMPACTO_LABEL[i]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Estado</label>
                  <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value as EstadoRiesgo })}>
                    {ESTADOS_RIESGO.map((s) => (
                      <option key={s} value={s}>
                        {ESTADOS_RIESGO_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label>Acciones de mitigación ({form.accionIds.length} seleccionada(s))</label>
                  <div className="fk-riesgo-buscador">
                    <input placeholder="Buscar por título o responsable" value={busquedaAccion} onChange={(e) => setBusquedaAccion(e.target.value)} />
                    <label className="fk-riesgo-check-area">
                      <input type="checkbox" checked={soloMiArea} onChange={(e) => setSoloMiArea(e.target.checked)} /> Solo de {AREAS_LABEL[area]}
                    </label>
                  </div>
                  <div className="fk-riesgo-selector-acciones">
                    {accionesFiltradas.length === 0 ? (
                      <p className="text-muted" style={{ margin: 6, fontSize: "0.82rem" }}>
                        No hay acciones que coincidan. Desmarca "Solo de {AREAS_LABEL[area]}" para ver las de otros equipos.
                      </p>
                    ) : (
                      accionesFiltradas.map((a) => (
                        <label key={a.id} className="fk-riesgo-opcion-accion">
                          <input type="checkbox" checked={form.accionIds.includes(a.id)} onChange={() => alternarAccion(a.id)} />
                          <span>
                            <strong>{a.titulo}</strong>
                            <span className="text-muted">
                              {" "}
                              · {AREAS_LABEL[a.area]} · {a.responsable} · {ESTADOS_ACCION_LABEL[a.estado]}
                            </span>
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              </div>
              <div className="flex-between" style={{ marginTop: 14 }}>
                <div>
                  {editandoId && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => {
                        const r = riesgos.find((x) => x.id === editandoId);
                        if (r) eliminar(r);
                      }}
                    >
                      Eliminar
                    </button>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={cancelar}>
                    Cancelar
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={guardando}>
                    {guardando ? "Guardando…" : "Guardar"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
