import { useState } from "react";
import { Link } from "react-router-dom";
import { AREAS, AREAS_LABEL, ESTADOS_RIESGO, ESTADOS_RIESGO_LABEL, IMPACTO_LABEL, PROBABILIDAD_LABEL } from "../types/fukutsu";
import type { Area, EstadoRiesgo, Riesgo } from "../types/fukutsu";
import { BadgeEstadoRiesgo, BadgeNivelRiesgo, BadgeTipoRiesgo, ListaAccionesMitigacion } from "./RiesgosPanel";

const ORDEN_NIVEL = { ALTO: 0, MEDIO: 1, BAJO: 2 } as const;

// Sección de riesgos del Dashboard general: conteo por estado, cuadro por equipo y el
// detalle de cada riesgo con sus acciones de mitigación. Por defecto muestra los que
// siguen vivos (abiertos + en mitigación), los de nivel alto primero.
export function RiesgosDashboard({ riesgos }: { riesgos: Riesgo[] }) {
  const [filtroEstado, setFiltroEstado] = useState<"VIGENTES" | EstadoRiesgo>("VIGENTES");
  const [filtroArea, setFiltroArea] = useState<"" | Area>("");

  const conteo: Record<EstadoRiesgo, number> = { ABIERTO: 0, EN_MITIGACION: 0, CERRADO: 0 };
  riesgos.forEach((r) => conteo[r.estado]++);
  const vigentes = riesgos.filter((r) => r.estado !== "CERRADO");
  const altosSinAccion = vigentes.filter((r) => r.nivel === "ALTO" && r.acciones.length === 0).length;

  const porEquipo = AREAS.map((area) => {
    const delArea = riesgos.filter((r) => r.area === area);
    return {
      area,
      abiertos: delArea.filter((r) => r.estado === "ABIERTO").length,
      mitigacion: delArea.filter((r) => r.estado === "EN_MITIGACION").length,
      cerrados: delArea.filter((r) => r.estado === "CERRADO").length,
      altos: delArea.filter((r) => r.estado !== "CERRADO" && r.nivel === "ALTO").length,
    };
  }).filter((f) => f.abiertos + f.mitigacion + f.cerrados > 0);

  const visibles = riesgos
    .filter((r) => (filtroEstado === "VIGENTES" ? r.estado !== "CERRADO" : r.estado === filtroEstado))
    .filter((r) => !filtroArea || r.area === filtroArea)
    .sort((a, b) => ORDEN_NIVEL[a.nivel] - ORDEN_NIVEL[b.nivel] || a.titulo.localeCompare(b.titulo));

  if (riesgos.length === 0) {
    return <p className="text-muted">Aún no hay riesgos ni hallazgos de auditoría registrados. Se crean desde la pestaña "Riesgos / Auditoría" de cada área.</p>;
  }

  return (
    <div>
      <div className="fk-contador-acciones">
        <div className="fk-contador-item">
          <p className={`fk-contador-valor ${conteo.ABIERTO > 0 ? "vencida" : ""}`}>{conteo.ABIERTO}</p>
          <p className="fk-contador-label">Abiertos</p>
        </div>
        <div className="fk-contador-item">
          <p className="fk-contador-valor">{conteo.EN_MITIGACION}</p>
          <p className="fk-contador-label">En mitigación</p>
        </div>
        <div className="fk-contador-item">
          <p className="fk-contador-valor">{conteo.CERRADO}</p>
          <p className="fk-contador-label">Cerrados</p>
        </div>
        <div className="fk-contador-item">
          <p className={`fk-contador-valor ${altosSinAccion > 0 ? "vencida" : ""}`}>{altosSinAccion}</p>
          <p className="fk-contador-label">Nivel alto sin acciones</p>
        </div>
      </div>

      {porEquipo.length > 0 && (
        <div style={{ overflowX: "auto", marginBottom: 16 }}>
          <table>
            <thead>
              <tr>
                <th>Equipo</th>
                <th style={{ textAlign: "right" }}>Abiertos</th>
                <th style={{ textAlign: "right" }}>En mitigación</th>
                <th style={{ textAlign: "right" }}>Cerrados</th>
                <th style={{ textAlign: "right" }}>Nivel alto vigentes</th>
              </tr>
            </thead>
            <tbody>
              {porEquipo.map((f) => (
                <tr key={f.area}>
                  <td>
                    <Link to={`/fukutsu/areas/${f.area}?tab=riesgos`}>{AREAS_LABEL[f.area]}</Link>
                  </td>
                  <td style={{ textAlign: "right" }}>{f.abiertos}</td>
                  <td style={{ textAlign: "right" }}>{f.mitigacion}</td>
                  <td style={{ textAlign: "right" }}>{f.cerrados}</td>
                  <td style={{ textAlign: "right" }}>{f.altos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex-between" style={{ gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <p style={{ margin: 0, fontWeight: 600 }}>Detalle de riesgos y auditoría ({visibles.length})</p>
        <div style={{ display: "flex", gap: 8 }}>
          <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value as "VIGENTES" | EstadoRiesgo)}>
            <option value="VIGENTES">Vigentes ({vigentes.length})</option>
            {ESTADOS_RIESGO.map((s) => (
              <option key={s} value={s}>
                {ESTADOS_RIESGO_LABEL[s]} ({conteo[s]})
              </option>
            ))}
          </select>
          <select value={filtroArea} onChange={(e) => setFiltroArea(e.target.value as "" | Area)}>
            <option value="">Todos los equipos</option>
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {AREAS_LABEL[a]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visibles.length === 0 ? (
        <p className="text-muted">No hay registros con ese filtro.</p>
      ) : (
        <div className="fk-riesgos-lista">
          {visibles.map((r) => (
            <details key={r.id} className={`fk-riesgo-card fk-riesgo-card-${r.nivel.toLowerCase()}`}>
              <summary className="fk-riesgo-resumen">
                <span className="fk-riesgo-titulo">{r.titulo}</span>
                <span className="fk-riesgo-meta">
                  {AREAS_LABEL[r.area]} · {r.responsable}
                  {r.areaRelacionada && ` · Relacionada: ${r.areaRelacionada.nombre}`} · {r.acciones.length} acción(es)
                </span>
                <span style={{ display: "flex", gap: 6 }}>
                  <BadgeTipoRiesgo tipo={r.tipo} />
                  <BadgeNivelRiesgo nivel={r.nivel} />
                  <BadgeEstadoRiesgo estado={r.estado} />
                </span>
              </summary>
              <p className="fk-riesgo-meta" style={{ marginTop: 8 }}>
                Probabilidad {PROBABILIDAD_LABEL[r.probabilidad]} · Impacto {IMPACTO_LABEL[r.impacto]}
              </p>
              {r.descripcion && <p className="fk-riesgo-descripcion">{r.descripcion}</p>}
              <p className="fk-riesgo-subtitulo">Acciones de mitigación</p>
              <ListaAccionesMitigacion riesgo={r} />
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
