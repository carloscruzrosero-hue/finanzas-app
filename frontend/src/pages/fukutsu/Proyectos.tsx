import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { usuarioActual } from "../../components/RutaProtegida";
import { AREAS, AREAS_LABEL, ESTADOS_HITO, ESTADOS_HITO_LABEL, ESTADOS_PROYECTO, ESTADOS_PROYECTO_LABEL } from "../../types/fukutsu";
import type { Area, EstadoHito, EstadoProyecto, Project, UsuarioAdmin } from "../../types/fukutsu";
import { fechaInputAIso, formatoFecha, isoAFechaInput } from "../../utils/formato";

interface FormularioProyecto {
  nombre: string;
  objetivo: string;
  ownerId: string;
  areas: Area[];
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoProyecto;
  pctAvance: string;
}

const FORM_VACIO: FormularioProyecto = {
  nombre: "",
  objetivo: "",
  ownerId: "",
  areas: [],
  fechaInicio: "",
  fechaFin: "",
  estado: "EN_PLAN",
  pctAvance: "0",
};

function puedeEditarProyecto(usuario: ReturnType<typeof usuarioActual>, proyecto: Project): boolean {
  return !!usuario && (usuario.rol === "SUPERADMIN" || usuario.rol === "ADMIN" || usuario.id === proyecto.ownerId);
}

export default function Proyectos() {
  const usuario = usuarioActual();
  const esAdmin = usuario?.rol === "SUPERADMIN" || usuario?.rol === "ADMIN";

  const [proyectos, setProyectos] = useState<Project[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [vista, setVista] = useState<"lista" | "owner">("lista");
  const [filtroOwner, setFiltroOwner] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [form, setForm] = useState<FormularioProyecto>(FORM_VACIO);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [expandidoId, setExpandidoId] = useState<number | null>(null);
  const [nuevoHito, setNuevoHito] = useState({ nombre: "", fecha: "" });
  const [nuevaBitacora, setNuevaBitacora] = useState({ avance: "", riesgos: "", proximosPasos: "" });
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  function cargar() {
    api
      .get<Project[]>("/proyectos", { params: { ownerId: filtroOwner || undefined, estado: filtroEstado || undefined } })
      .then((res) => setProyectos(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(cargar, [filtroOwner, filtroEstado]);

  useEffect(() => {
    if (esAdmin) {
      api
        .get<UsuarioAdmin[]>("/usuarios")
        .then((res) => setUsuarios(res.data.filter((u) => u.activo && u.accesos.some((a) => a.app === "FUKUTSU"))))
        .catch((err) => setError(mensajeError(err)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const propietarios = useMemo(() => {
    const mapa = new Map<number, string>();
    proyectos.forEach((p) => mapa.set(p.ownerId, p.owner.nombre));
    return Array.from(mapa.entries());
  }, [proyectos]);

  function cancelar() {
    setEditandoId(null);
    setForm(FORM_VACIO);
    setMostrarForm(false);
  }

  function editar(p: Project) {
    setEditandoId(p.id);
    setForm({
      nombre: p.nombre,
      objetivo: p.objetivo ?? "",
      ownerId: String(p.ownerId),
      areas: p.areas,
      fechaInicio: isoAFechaInput(p.fechaInicio),
      fechaFin: p.fechaFin ? isoAFechaInput(p.fechaFin) : "",
      estado: p.estado,
      pctAvance: String(p.pctAvance),
    });
    setMostrarForm(true);
  }

  function alternarArea(area: Area) {
    setForm((f) => ({ ...f, areas: f.areas.includes(area) ? f.areas.filter((a) => a !== area) : [...f.areas, area] }));
  }

  async function guardar(e: FormEvent) {
    e.preventDefault();
    setError("");
    setExito("");
    try {
      if (editandoId) {
        await api.put(`/proyectos/${editandoId}`, {
          nombre: form.nombre,
          objetivo: form.objetivo || null,
          areas: form.areas,
          fechaInicio: fechaInputAIso(form.fechaInicio),
          fechaFin: form.fechaFin === "" ? null : fechaInputAIso(form.fechaFin),
          estado: form.estado,
          pctAvance: Number(form.pctAvance),
        });
        setExito("Proyecto actualizado.");
      } else {
        await api.post("/proyectos", {
          nombre: form.nombre,
          objetivo: form.objetivo || undefined,
          ownerId: Number(form.ownerId),
          areas: form.areas,
          fechaInicio: fechaInputAIso(form.fechaInicio),
          fechaFin: form.fechaFin === "" ? undefined : fechaInputAIso(form.fechaFin),
          estado: form.estado,
          pctAvance: Number(form.pctAvance),
        });
        setExito("Proyecto creado.");
      }
      cancelar();
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function agregarHito(proyectoId: number) {
    if (!nuevoHito.nombre.trim() || !nuevoHito.fecha) return;
    setError("");
    try {
      await api.post(`/proyectos/${proyectoId}/hitos`, { nombre: nuevoHito.nombre, fecha: fechaInputAIso(nuevoHito.fecha) });
      setNuevoHito({ nombre: "", fecha: "" });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function cambiarEstadoHito(proyectoId: number, hitoId: number, estado: EstadoHito) {
    setError("");
    try {
      await api.put(`/proyectos/${proyectoId}/hitos/${hitoId}`, { estado });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function agregarBitacora(proyectoId: number) {
    if (!nuevaBitacora.avance.trim()) return;
    setError("");
    try {
      await api.post(`/proyectos/${proyectoId}/bitacora`, {
        avance: nuevaBitacora.avance,
        riesgos: nuevaBitacora.riesgos || undefined,
        proximosPasos: nuevaBitacora.proximosPasos || undefined,
      });
      setNuevaBitacora({ avance: "", riesgos: "", proximosPasos: "" });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  function tarjetaProyecto(p: Project) {
    const editable = puedeEditarProyecto(usuario, p);
    return (
      <div className="fk-card" key={p.id}>
        <div className="flex-between">
          <div>
            <p style={{ fontWeight: 600, margin: "0 0 4px" }}>{p.nombre}</p>
            <p className="text-muted" style={{ margin: 0, fontSize: "0.82rem" }}>
              Owner: {p.owner.nombre} · {p.areas.map((a) => AREAS_LABEL[a]).join(", ")} · {formatoFecha(p.fechaInicio)}
              {p.fechaFin ? ` — ${formatoFecha(p.fechaFin)}` : ""} · Avance: {p.pctAvance}%
            </p>
          </div>
          <span className={`fk-badge-estado fk-badge-estado-proyecto-${p.estado.toLowerCase()}`}>{ESTADOS_PROYECTO_LABEL[p.estado]}</span>
        </div>
        {p.objetivo && <p style={{ marginTop: 10, fontSize: "0.88rem" }}>{p.objetivo}</p>}

        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          {editable && (
            <button className="btn btn-secondary" onClick={() => editar(p)}>
              Editar
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => setExpandidoId(expandidoId === p.id ? null : p.id)}>
            Hitos ({p.hitos.length}) y bitácora ({p.bitacora.length})
          </button>
        </div>

        {expandidoId === p.id && (
          <div style={{ marginTop: 14, borderTop: "1px solid var(--fk-gray)", paddingTop: 12 }}>
            <p style={{ fontWeight: 600, fontSize: "0.85rem", marginBottom: 8 }}>Hitos</p>
            {p.hitos.length === 0 && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Sin hitos todavía.</p>}
            {p.hitos.map((h) => (
              <div key={h.id} className="flex-between" style={{ marginBottom: 8 }}>
                <p style={{ margin: 0, fontSize: "0.86rem" }}>
                  {h.nombre} <span className="text-muted">({formatoFecha(h.fecha)})</span>
                </p>
                {editable ? (
                  <select value={h.estado} onChange={(e) => cambiarEstadoHito(p.id, h.id, e.target.value as EstadoHito)}>
                    {ESTADOS_HITO.map((est) => (
                      <option key={est} value={est}>
                        {ESTADOS_HITO_LABEL[est]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-muted" style={{ fontSize: "0.82rem" }}>
                    {ESTADOS_HITO_LABEL[h.estado]}
                  </span>
                )}
              </div>
            ))}
            {editable && (
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <input
                  placeholder="Nombre del hito"
                  style={{ flex: 1 }}
                  value={nuevoHito.nombre}
                  onChange={(e) => setNuevoHito({ ...nuevoHito, nombre: e.target.value })}
                />
                <input type="date" value={nuevoHito.fecha} onChange={(e) => setNuevoHito({ ...nuevoHito, fecha: e.target.value })} />
                <button className="btn btn-secondary" onClick={() => agregarHito(p.id)}>
                  Agregar
                </button>
              </div>
            )}

            <p style={{ fontWeight: 600, fontSize: "0.85rem", margin: "16px 0 8px" }}>Bitácora de seguimiento</p>
            {p.bitacora.length === 0 && <p className="text-muted" style={{ fontSize: "0.85rem" }}>Sin entradas todavía.</p>}
            {p.bitacora.map((b) => (
              <div key={b.id} style={{ marginBottom: 10 }}>
                <p style={{ margin: 0, fontSize: "0.85rem" }}>
                  <strong>{b.autorNombre}</strong> <span className="text-muted">{formatoFecha(b.fecha)}</span>
                </p>
                <p style={{ margin: "2px 0 0", fontSize: "0.86rem" }}>Avance: {b.avance}</p>
                {b.riesgos && <p style={{ margin: "2px 0 0", fontSize: "0.86rem" }}>Riesgos: {b.riesgos}</p>}
                {b.proximosPasos && <p style={{ margin: "2px 0 0", fontSize: "0.86rem" }}>Próximos pasos: {b.proximosPasos}</p>}
              </div>
            ))}
            {editable && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10 }}>
                <input
                  placeholder="Avance"
                  value={nuevaBitacora.avance}
                  onChange={(e) => setNuevaBitacora({ ...nuevaBitacora, avance: e.target.value })}
                />
                <input
                  placeholder="Riesgos (opcional)"
                  value={nuevaBitacora.riesgos}
                  onChange={(e) => setNuevaBitacora({ ...nuevaBitacora, riesgos: e.target.value })}
                />
                <input
                  placeholder="Próximos pasos (opcional)"
                  value={nuevaBitacora.proximosPasos}
                  onChange={(e) => setNuevaBitacora({ ...nuevaBitacora, proximosPasos: e.target.value })}
                />
                <button className="btn btn-secondary" style={{ alignSelf: "flex-start" }} onClick={() => agregarBitacora(p.id)}>
                  Agregar entrada
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 14 }}>
        <div>
          <h2 className="fk-titulo" style={{ marginBottom: 4 }}>
            Proyectos
          </h2>
          <p className="fk-subtitulo" style={{ marginBottom: 0 }}>
            Seguimiento con hitos y bitácora. Solo el owner o un admin pueden editar.
          </p>
        </div>
        {esAdmin && (
          <button className="btn" style={{ background: "#174B82", color: "#fff" }} onClick={() => (mostrarForm ? cancelar() : setMostrarForm(true))}>
            {mostrarForm ? "Cancelar" : "+ Nuevo proyecto"}
          </button>
        )}
      </div>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
      {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

      {mostrarForm && esAdmin && (
        <form onSubmit={guardar} className="fk-card">
          <div className="form-grid">
            <div className="field">
              <label>Nombre</label>
              <input required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
            </div>
            {!editandoId && (
              <div className="field">
                <label>Owner</label>
                <select required value={form.ownerId} onChange={(e) => setForm({ ...form, ownerId: e.target.value })}>
                  <option value="">— Selecciona —</option>
                  {usuarios.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="field">
              <label>Fecha inicio</label>
              <input required type="date" value={form.fechaInicio} onChange={(e) => setForm({ ...form, fechaInicio: e.target.value })} />
            </div>
            <div className="field">
              <label>Fecha fin (opcional)</label>
              <input type="date" value={form.fechaFin} onChange={(e) => setForm({ ...form, fechaFin: e.target.value })} />
            </div>
            <div className="field">
              <label>Estado</label>
              <select value={form.estado} onChange={(e) => setForm({ ...form, estado: e.target.value as EstadoProyecto })}>
                {ESTADOS_PROYECTO.map((est) => (
                  <option key={est} value={est}>
                    {ESTADOS_PROYECTO_LABEL[est]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>% Avance</label>
              <input required type="number" min="0" max="100" value={form.pctAvance} onChange={(e) => setForm({ ...form, pctAvance: e.target.value })} />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Objetivo</label>
              <textarea rows={2} value={form.objetivo} onChange={(e) => setForm({ ...form, objetivo: e.target.value })} />
            </div>
            <div className="field" style={{ gridColumn: "1 / -1" }}>
              <label>Áreas</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                {AREAS.map((a) => (
                  <label key={a} style={{ display: "flex", alignItems: "center", gap: 4, fontWeight: 400 }}>
                    <input type="checkbox" checked={form.areas.includes(a)} onChange={() => alternarArea(a)} />
                    {AREAS_LABEL[a]}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="field" style={{ marginTop: 16 }}>
            <button type="submit" className="btn" style={{ background: "#174B82", color: "#fff" }} disabled={form.areas.length === 0}>
              {editandoId ? "Guardar cambios" : "Crear proyecto"}
            </button>
          </div>
        </form>
      )}

      <div className="fk-card" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div className="fk-tabs" style={{ marginBottom: 0, border: "none" }}>
          <button className={`fk-tab ${vista === "lista" ? "active" : ""}`} onClick={() => setVista("lista")}>
            Lista
          </button>
          <button className={`fk-tab ${vista === "owner" ? "active" : ""}`} onClick={() => setVista("owner")}>
            Agrupado por owner
          </button>
        </div>
        <select value={filtroOwner} onChange={(e) => setFiltroOwner(e.target.value)}>
          <option value="">Todos los owners</option>
          {propietarios.map(([id, nombre]) => (
            <option key={id} value={id}>
              {nombre}
            </option>
          ))}
        </select>
        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
          <option value="">Todos los estados</option>
          {ESTADOS_PROYECTO.map((est) => (
            <option key={est} value={est}>
              {ESTADOS_PROYECTO_LABEL[est]}
            </option>
          ))}
        </select>
      </div>

      {proyectos.length === 0 ? (
        <div className="fk-card">
          <p className="text-muted">No hay proyectos registrados con estos filtros.</p>
        </div>
      ) : vista === "lista" ? (
        proyectos.map((p) => tarjetaProyecto(p))
      ) : (
        propietarios.map(([ownerId, nombre]) => (
          <div key={ownerId} style={{ marginBottom: 10 }}>
            <h3 className="titulo-icono">{nombre}</h3>
            {proyectos.filter((p) => p.ownerId === ownerId).map((p) => tarjetaProyecto(p))}
          </div>
        ))
      )}
    </div>
  );
}
