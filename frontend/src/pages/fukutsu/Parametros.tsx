import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import type { AreaCatalogo } from "../../types/fukutsu";

// Parámetros (solo SUPERADMIN): por ahora, la paleta de áreas que se usa en las listas
// desplegables de dependencias y riesgos. Las áreas no se borran, se desactivan: así las
// dependencias y riesgos que ya las usan no quedan apuntando a algo inexistente.
export default function Parametros() {
  const [areas, setAreas] = useState<AreaCatalogo[]>([]);
  const [nueva, setNueva] = useState("");
  const [enEdicion, setEnEdicion] = useState<{ id: number; nombre: string } | null>(null);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  function cargar() {
    api
      .get<AreaCatalogo[]>("/areas-catalogo", { params: { todas: 1 } })
      .then((res) => setAreas(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(cargar, []);

  async function crear(e: FormEvent) {
    e.preventDefault();
    if (!nueva.trim()) return;
    try {
      await api.post("/areas-catalogo", { nombre: nueva.trim() });
      setExito(`Área "${nueva.trim()}" agregada a la paleta.`);
      setNueva("");
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function guardarNombre() {
    if (!enEdicion || !enEdicion.nombre.trim()) return;
    try {
      await api.put(`/areas-catalogo/${enEdicion.id}`, { nombre: enEdicion.nombre.trim() });
      setEnEdicion(null);
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  async function alternarActivo(area: AreaCatalogo) {
    try {
      await api.put(`/areas-catalogo/${area.id}`, { activo: !area.activo });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  const activas = areas.filter((a) => a.activo).length;

  return (
    <div>
      <h2 className="fk-titulo">Parámetros</h2>
      <p className="fk-subtitulo">Configuración general de Fukutsu. Solo visible para el superadministrador.</p>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
      {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

      <div className="fk-card">
        <h3 className="titulo-icono" style={{ marginTop: 0 }}>
          Paleta de áreas
        </h3>
        <p className="text-muted" style={{ marginTop: 0, fontSize: "0.85rem" }}>
          Áreas que se pueden elegir como "área de la que dependemos" en las acciones y como "área relacionada" en los riesgos. {activas} activa(s).
          Desactivar un área la quita de las listas, pero se conserva en lo ya registrado.
        </p>

        <form onSubmit={crear} className="fk-parametros-nueva">
          <input placeholder="Nueva área (ej. Legal)" value={nueva} maxLength={60} onChange={(e) => setNueva(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={nueva.trim().length < 2}>
            + Agregar área
          </button>
        </form>

        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Área</th>
                <th>Estado</th>
                <th style={{ textAlign: "right" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => (
                <tr key={a.id} style={a.activo ? undefined : { opacity: 0.55 }}>
                  <td>
                    {enEdicion?.id === a.id ? (
                      <input
                        autoFocus
                        value={enEdicion.nombre}
                        maxLength={60}
                        onChange={(e) => setEnEdicion({ id: a.id, nombre: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") guardarNombre();
                          if (e.key === "Escape") setEnEdicion(null);
                        }}
                      />
                    ) : (
                      a.nombre
                    )}
                  </td>
                  <td>{a.activo ? "Activa" : "Inactiva"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {enEdicion?.id === a.id ? (
                      <>
                        <button type="button" className="btn btn-primary" onClick={guardarNombre}>
                          Guardar
                        </button>{" "}
                        <button type="button" className="btn btn-secondary" onClick={() => setEnEdicion(null)}>
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="btn btn-secondary" onClick={() => setEnEdicion({ id: a.id, nombre: a.nombre })}>
                          Renombrar
                        </button>{" "}
                        <button type="button" className="btn btn-secondary" onClick={() => alternarActivo(a)}>
                          {a.activo ? "Desactivar" : "Activar"}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
