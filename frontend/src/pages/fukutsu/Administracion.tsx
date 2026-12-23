import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { usuarioActual } from "../../components/RutaProtegida";
import { AREAS, AREAS_LABEL, ROLES_USUARIO_LABEL } from "../../types/fukutsu";
import type { RegistroAuditoria, UsuarioAdmin } from "../../types/fukutsu";
import type { AppNombre, RolUsuario } from "../../types/auth";

const ROLES: RolUsuario[] = ["SUPERADMIN", "ADMIN", "EDITOR", "LECTOR"];
const APPS: AppNombre[] = ["BONDIA", "FUKUTSU"];

interface FormularioUsuario {
  nombre: string;
  email: string;
  passwordTemporal: string;
  rol: RolUsuario;
  activo: boolean;
  apps: AppNombre[];
  areas: string[];
}

const FORM_VACIO: FormularioUsuario = {
  nombre: "",
  email: "",
  passwordTemporal: "",
  rol: "LECTOR",
  activo: true,
  apps: [],
  areas: [],
};

function alternar<T>(lista: T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((v) => v !== valor) : [...lista, valor];
}

export default function Administracion() {
  const miUsuario = usuarioActual();
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [auditoria, setAuditoria] = useState<RegistroAuditoria[]>([]);
  const [form, setForm] = useState<FormularioUsuario>(FORM_VACIO);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [mostrarAuditoria, setMostrarAuditoria] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  function cargarUsuarios() {
    api
      .get<UsuarioAdmin[]>("/usuarios")
      .then((res) => setUsuarios(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  function cargarAuditoria() {
    api
      .get<RegistroAuditoria[]>("/usuarios/auditoria")
      .then((res) => setAuditoria(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(() => {
    cargarUsuarios();
    cargarAuditoria();
  }, []);

  function editar(u: UsuarioAdmin) {
    setEditandoId(u.id);
    setForm({
      nombre: u.nombre,
      email: u.email,
      passwordTemporal: "",
      rol: u.rol,
      activo: u.activo,
      apps: u.accesos.map((a) => a.app).filter((a) => a !== "BONDIA" || u.rol === "SUPERADMIN"),
      areas: u.areasRoles.map((a) => a.area),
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
        await api.put(`/usuarios/${editandoId}`, { nombre: form.nombre, rol: form.rol, activo: form.activo });
        await api.put(`/usuarios/${editandoId}/accesos`, { apps: form.apps });
        await api.put(`/usuarios/${editandoId}/areas`, { areas: form.areas });
        setExito("Usuario actualizado.");
      } else {
        await api.post("/usuarios", {
          nombre: form.nombre,
          email: form.email,
          passwordTemporal: form.passwordTemporal,
          rol: form.rol,
          apps: form.apps,
          areas: form.areas,
        });
        setExito("Usuario creado.");
      }
      cancelar();
      cargarUsuarios();
      cargarAuditoria();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function alternarActivo(u: UsuarioAdmin) {
    setError("");
    try {
      await api.put(`/usuarios/${u.id}`, { activo: !u.activo });
      cargarUsuarios();
      cargarAuditoria();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function resetearPassword(u: UsuarioAdmin) {
    const passwordTemporal = window.prompt(`Nueva contraseña temporal para ${u.nombre} (mínimo 8 caracteres):`);
    if (!passwordTemporal) return;
    if (passwordTemporal.length < 8) {
      setError("La contraseña temporal debe tener al menos 8 caracteres.");
      return;
    }
    setError("");
    setExito("");
    try {
      await api.post(`/usuarios/${u.id}/resetear-password`, { passwordTemporal });
      setExito(`Contraseña temporal asignada a ${u.nombre}. Deberá cambiarla en su próximo ingreso.`);
      cargarAuditoria();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 16 }}>
        <h2 className="fk-titulo" style={{ marginBottom: 0 }}>
          Administración de usuarios
        </h2>
        <button className="btn" style={{ background: "#0062CE", color: "#fff" }} onClick={() => (mostrarForm ? cancelar() : setMostrarForm(true))}>
          {mostrarForm ? "Cancelar" : "+ Nuevo usuario"}
        </button>
      </div>

        {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
        {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

        {mostrarForm && (
          <form onSubmit={guardar} className="card" style={{ marginBottom: 20 }}>
            <div className="form-grid">
              <div className="field">
                <label>Nombre</label>
                <input required value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
              </div>
              <div className="field">
                <label>Correo</label>
                <input
                  required
                  type="email"
                  disabled={!!editandoId}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              {!editandoId && (
                <div className="field">
                  <label>Contraseña temporal</label>
                  <input
                    required
                    minLength={8}
                    value={form.passwordTemporal}
                    onChange={(e) => setForm({ ...form, passwordTemporal: e.target.value })}
                  />
                </div>
              )}
              <div className="field">
                <label>Rol</label>
                <select
                  value={form.rol}
                  onChange={(e) => {
                    const rol = e.target.value as RolUsuario;
                    // Bondía es exclusivo de SUPERADMIN: al bajar de rol se quita el acceso.
                    setForm({ ...form, rol, apps: rol === "SUPERADMIN" ? form.apps : form.apps.filter((a) => a !== "BONDIA") });
                  }}
                  disabled={miUsuario?.rol !== "SUPERADMIN" && form.rol === "SUPERADMIN"}
                >
                  {ROLES.filter((r) => r !== "SUPERADMIN" || miUsuario?.rol === "SUPERADMIN").map((r) => (
                    <option key={r} value={r}>
                      {ROLES_USUARIO_LABEL[r]}
                    </option>
                  ))}
                </select>
              </div>
              {editandoId && (
                <div className="field">
                  <label>Estado</label>
                  <select value={form.activo ? "1" : "0"} onChange={(e) => setForm({ ...form, activo: e.target.value === "1" })}>
                    <option value="1">Activo</option>
                    <option value="0">Inactivo</option>
                  </select>
                </div>
              )}
            </div>

            <div className="field" style={{ marginTop: 12 }}>
              <label>Acceso a apps</label>
              <div style={{ display: "flex", gap: 16 }}>
                {APPS.map((a) => {
                  // Bondía (finanzas personales) solo la otorga un SUPERADMIN y solo a otro
                  // SUPERADMIN — el backend lo valida igual (ver validarAccesoBondia).
                  const bloqueada = a === "BONDIA" && (form.rol !== "SUPERADMIN" ? true : !form.apps.includes(a) && miUsuario?.rol !== "SUPERADMIN");
                  return (
                    <label key={a} style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 400, opacity: bloqueada ? 0.5 : 1 }}>
                      <input
                        type="checkbox"
                        checked={form.apps.includes(a)}
                        disabled={bloqueada}
                        onChange={() => setForm({ ...form, apps: alternar(form.apps, a) })}
                      />
                      {a}
                    </label>
                  );
                })}
              </div>
              <p className="text-muted" style={{ margin: "6px 0 0", fontSize: "0.8rem" }}>
                El acceso a Bondía es exclusivo para superadministradores y solo lo puede otorgar el superadministrador.
              </p>
            </div>

            {form.rol === "EDITOR" && (
              <div className="field" style={{ marginTop: 12 }}>
                <label>Áreas asignadas (edición)</label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                  {AREAS.map((a) => (
                    <label key={a} style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 400 }}>
                      <input type="checkbox" checked={form.areas.includes(a)} onChange={() => setForm({ ...form, areas: alternar(form.areas, a) })} />
                      {AREAS_LABEL[a]}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="field" style={{ marginTop: 16 }}>
              <button type="submit" className="btn" style={{ background: "#0062CE", color: "#fff" }}>
                {editandoId ? "Guardar cambios" : "Crear usuario"}
              </button>
            </div>
          </form>
        )}

        <div className="card" style={{ padding: 0, marginBottom: 20 }}>
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Apps</th>
                <th>Áreas</th>
                <th>Estado</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {usuarios.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-muted" style={{ textAlign: "center", padding: 24 }}>
                    No hay usuarios registrados todavía.
                  </td>
                </tr>
              )}
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td>{u.nombre}</td>
                  <td>{u.email}</td>
                  <td>{ROLES_USUARIO_LABEL[u.rol]}</td>
                  <td>{u.accesos.map((a) => a.app).join(", ") || "—"}</td>
                  <td>{u.areasRoles.map((a) => AREAS_LABEL[a.area]).join(", ") || "—"}</td>
                  <td>
                    <span style={{ color: u.activo ? "var(--fk-exito)" : "var(--fk-critico)", fontWeight: 600 }}>{u.activo ? "Activo" : "Inactivo"}</span>
                    {u.debeCambiarPassword && <div style={{ fontSize: 12, color: "var(--fk-texto-muted)" }}>cambio pendiente</div>}
                  </td>
                  <td className="gap-sm">
                    <button className="btn btn-secondary" onClick={() => editar(u)}>
                      Editar
                    </button>
                    <button className="btn btn-secondary" onClick={() => resetearPassword(u)}>
                      Resetear contraseña
                    </button>
                    <button className={`btn ${u.activo ? "btn-danger" : "btn-secondary"}`} onClick={() => alternarActivo(u)}>
                      {u.activo ? "Desactivar" : "Activar"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button className="btn btn-secondary" onClick={() => setMostrarAuditoria(!mostrarAuditoria)}>
          {mostrarAuditoria ? "Ocultar auditoría" : "Ver auditoría"}
        </button>

        {mostrarAuditoria && (
          <div className="card" style={{ padding: 0, marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Actor</th>
                  <th>Acción</th>
                  <th>Entidad</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {auditoria.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-muted" style={{ textAlign: "center", padding: 24 }}>
                      Sin registros de auditoría todavía.
                    </td>
                  </tr>
                )}
                {auditoria.map((r) => (
                  <tr key={r.id}>
                    <td>{new Date(r.fecha).toLocaleString("es-CO")}</td>
                    <td>{r.actorNombre}</td>
                    <td>{r.accion}</td>
                    <td>
                      {r.entidad}
                      {r.entidadId ? ` #${r.entidadId}` : ""}
                    </td>
                    <td style={{ fontSize: 12, fontFamily: "monospace", maxWidth: 320, overflowWrap: "break-word" }}>
                      {r.valorNuevo ? JSON.stringify(r.valorNuevo) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}
