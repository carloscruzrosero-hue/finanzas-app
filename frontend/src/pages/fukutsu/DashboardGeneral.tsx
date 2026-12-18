import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { IconoDependencia } from "../../components/IconosFukutsu";
import { GaugeOdometro } from "../../components/GaugeOdometro";
import { ICONO_AREA } from "../../utils/iconosFukutsu";
import { AREAS, AREAS_LABEL, ESTADOS_ACCION_ABIERTOS, ESTADOS_PROYECTO_EN_RIESGO, ESTADOS_PROYECTO_LABEL } from "../../types/fukutsu";
import type { Action, Area, Indicator, IndicatorValue, Project } from "../../types/fukutsu";
import { calcularPctAvance, calcularSemaforo, ultimoValorConDatos } from "../../utils/indicadores";
import type { Semaforo } from "../../utils/indicadores";

// Severidad para elegir el "peor" semáforo de un área cuando tiene varios indicadores
// (sección 3 del prompt: "un semáforo por área") — rojo pesa más que amarillo, y "sin
// datos" (gris) pesa más que verde porque no tener dato no debería leerse como "bien".
const SEVERIDAD: Record<Semaforo, number> = { rojo: 3, amarillo: 2, gris: 1, verde: 0 };

export default function DashboardGeneral() {
  const [indicadores, setIndicadores] = useState<Indicator[]>([]);
  const [valores, setValores] = useState<IndicatorValue[]>([]);
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [proyectos, setProyectos] = useState<Project[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<{ indicadores: Indicator[]; valores: IndicatorValue[] }>("/indicadores/valores")
      .then((res) => {
        setIndicadores(res.data.indicadores);
        setValores(res.data.valores);
      })
      .catch((err) => setError(mensajeError(err)));
    api
      .get<Action[]>("/acciones")
      .then((res) => setAcciones(res.data))
      .catch((err) => setError(mensajeError(err)));
    api
      .get<Project[]>("/proyectos")
      .then((res) => setProyectos(res.data))
      .catch((err) => setError(mensajeError(err)));
  }, []);

  // Tipo de retorno explícito: sin él, TS infiere el campo semaforoArea como el
  // literal de su valor inicial ("gris") en vez de Semaforo, porque la reasignación
  // ocurre dentro del closure de .map() — un gotcha conocido del control-flow
  // analysis que solo aparece al comparar semaforoArea con un literal (===) fuera de
  // esta función, como hace cumplimientoGlobalPct más abajo.
  function resumenArea(area: Area): {
    semaforoArea: Semaforo;
    kpisDestacados: { nombre: string; pct: number | null; semaforo: Semaforo }[];
    pctPromedio: number | null;
    abiertas: number;
    vencidas: number;
    totalIndicadores: number;
  } {
    const indicadoresArea = indicadores.filter((i) => i.areas.includes(area));
    let semaforoArea: Semaforo = "gris";
    const pctsConDato: number[] = [];
    const kpisDestacados = indicadoresArea.slice(0, 3).map((ind) => {
      const ultimo = ultimoValorConDatos(valores, ind.id);
      const pct = calcularPctAvance(ultimo?.real ?? null, ultimo?.meta ?? ind.metaDefecto ?? null, ind.direccion);
      const semaforo = calcularSemaforo(pct, ind.umbralVerde, ind.umbralAmarillo);
      if (SEVERIDAD[semaforo] > SEVERIDAD[semaforoArea]) semaforoArea = semaforo;
      return { nombre: ind.nombre, pct, semaforo };
    });

    // pctPromedio se calcula sobre TODOS los indicadores del área (no solo los 3
    // destacados) para alimentar el gauge de "Avance por área" con una lectura
    // representativa del área completa.
    indicadoresArea.forEach((ind) => {
      const ultimo = ultimoValorConDatos(valores, ind.id);
      const pct = calcularPctAvance(ultimo?.real ?? null, ultimo?.meta ?? ind.metaDefecto ?? null, ind.direccion);
      if (pct !== null) pctsConDato.push(pct);
    });
    const pctPromedio = pctsConDato.length > 0 ? pctsConDato.reduce((a, b) => a + b, 0) / pctsConDato.length : null;

    const accionesArea = acciones.filter((a) => a.area === area);
    const abiertas = accionesArea.filter((a) => ESTADOS_ACCION_ABIERTOS.includes(a.estado)).length;
    const vencidas = accionesArea.filter((a) => a.vencida).length;

    return { semaforoArea, kpisDestacados, pctPromedio, abiertas, vencidas, totalIndicadores: indicadoresArea.length };
  }

  const resumenes = AREAS.map((area) => ({ area, r: resumenArea(area) }));

  const proyectosEnRiesgo = proyectos.filter((p) => ESTADOS_PROYECTO_EN_RIESGO.includes(p.estado));

  const totalAbiertas = acciones.filter((a) => ESTADOS_ACCION_ABIERTOS.includes(a.estado)).length;
  const totalVencidas = acciones.filter((a) => a.vencida).length;

  const dependenciasPorArea = AREAS.map((area) => ({
    area,
    acciones: acciones.filter((a) => a.area === area && a.dependencias && a.dependencias.trim() !== ""),
  })).filter((g) => g.acciones.length > 0);

  // Cumplimiento global: % de áreas con indicadores cargados cuyo semáforo es verde —
  // alimenta el primer stat tile de la franja ejecutiva.
  const areasConIndicadores = resumenes.filter(({ r }) => r.totalIndicadores > 0);
  const areasEnVerde = areasConIndicadores.filter(({ r }) => r.semaforoArea === "verde").length;
  const cumplimientoGlobalPct = areasConIndicadores.length > 0 ? Math.round((areasEnVerde / areasConIndicadores.length) * 100) : null;
  const cumplimientoGlobalEstado: "verde" | "amarillo" | "rojo" =
    cumplimientoGlobalPct === null || cumplimientoGlobalPct < 50 ? "rojo" : cumplimientoGlobalPct < 80 ? "amarillo" : "verde";

  return (
    <div>
      <h2 className="fk-titulo">Dashboard general</h2>
      <p className="fk-subtitulo">Reporte gerencial consolidado: cumplimiento global, avance por área, acciones, dependencias y proyectos en riesgo.</p>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}

      <div className="fk-resumen-ejecutivo">
        <div className={`fk-stat-tile fk-stat-tile-${cumplimientoGlobalEstado}`}>
          <p className="fk-stat-tile-valor">{cumplimientoGlobalPct === null ? "—" : `${cumplimientoGlobalPct}%`}</p>
          <p className="fk-stat-tile-label">Cumplimiento global</p>
        </div>
        <div className="fk-stat-tile fk-stat-tile-en-curso">
          <p className="fk-stat-tile-valor">{totalAbiertas}</p>
          <p className="fk-stat-tile-label">Acciones abiertas</p>
        </div>
        <div className={`fk-stat-tile fk-stat-tile-${totalVencidas > 0 ? "rojo" : "verde"}`}>
          <p className="fk-stat-tile-valor">{totalVencidas}</p>
          <p className="fk-stat-tile-label">Acciones vencidas</p>
        </div>
        <div className={`fk-stat-tile fk-stat-tile-${proyectosEnRiesgo.length > 0 ? "amarillo" : "verde"}`}>
          <p className="fk-stat-tile-valor">{proyectosEnRiesgo.length}</p>
          <p className="fk-stat-tile-label">Proyectos en riesgo</p>
        </div>
      </div>

      <p className="fk-frase-motivadora">La eficiencia operativa se construye todos los días: en cada indicador al día, cada acción cerrada a tiempo y cada proyecto cumplido.</p>

      <div className="fk-card">
        <h3 className="titulo-icono" style={{ marginTop: 0 }}>
          Avance por área
        </h3>
        <div className="fk-gauges-area">
          {resumenes.map(({ area, r }) => {
            const IconoArea = ICONO_AREA[area];
            const puntoClave = r.kpisDestacados[0];
            return (
              <Link to={`/fukutsu/areas/${area}`} className="fk-gauge-area-item" key={area}>
                <p className="fk-gauge-area-titulo">
                  <IconoArea size={16} /> {AREAS_LABEL[area]}
                </p>
                <GaugeOdometro
                  pct={r.pctPromedio}
                  semaforo={r.semaforoArea}
                  valorTexto={r.pctPromedio === null ? "—" : `${Math.round(r.pctPromedio)}%`}
                  size={100}
                />
                {r.totalIndicadores === 0 ? (
                  <p className="fk-gauge-area-detalle text-muted">Sin indicadores en el catálogo.</p>
                ) : (
                  puntoClave && (
                    <p className="fk-gauge-area-detalle">
                      <span className={`fk-dot fk-dot-${puntoClave.semaforo}`} /> {puntoClave.nombre}
                    </p>
                  )
                )}
                <p className="fk-gauge-area-acciones">
                  {r.abiertas} abiertas
                  {r.vencidas > 0 && <span className="vencida"> · {r.vencidas} vencidas</span>}
                </p>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="fk-card">
        <h3 className="titulo-icono" style={{ marginTop: 0 }}>
          Acciones pendientes
        </h3>
        <div className="fk-contador-acciones">
          <div className="fk-contador-item">
            <p className="fk-contador-valor">{totalAbiertas}</p>
            <p className="fk-contador-label">Abiertas (todas las áreas)</p>
          </div>
          <div className="fk-contador-item">
            <p className={`fk-contador-valor ${totalVencidas > 0 ? "vencida" : ""}`}>{totalVencidas}</p>
            <p className="fk-contador-label">Vencidas</p>
          </div>
        </div>
        <ul className="fk-acciones-por-equipo">
          {resumenes.map(({ area, r }) => {
            const IconoArea = ICONO_AREA[area];
            return (
              <li key={area}>
                <Link to={`/fukutsu/areas/${area}?tab=acciones`}>
                  <IconoArea size={16} /> {AREAS_LABEL[area]}
                </Link>
                <span>
                  {r.abiertas} abiertas
                  {r.vencidas > 0 && <span className="vencida"> · {r.vencidas} vencidas</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="fk-card">
        <h3 className="titulo-icono" style={{ marginTop: 0 }}>
          Dependencias entre equipos
        </h3>
        {dependenciasPorArea.length === 0 ? (
          <p className="text-muted">No hay dependencias registradas entre equipos.</p>
        ) : (
          dependenciasPorArea.map(({ area, acciones: accionesArea }) => {
            const IconoArea = ICONO_AREA[area];
            return (
              <div key={area} style={{ marginBottom: 14 }}>
                <p className="fk-dependencia-grupo-titulo">
                  <IconoArea size={16} /> {AREAS_LABEL[area]}
                </p>
                {accionesArea.map((a) => (
                  <div key={a.id} className="fk-dependencia-linea" style={{ marginLeft: 22 }}>
                    <IconoDependencia size={14} />
                    <span>
                      <strong>{a.titulo}</strong> ({a.responsable}) — {a.dependencias}
                    </span>
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>

      <div className="fk-card">
        <h3 className="titulo-icono" style={{ marginTop: 0 }}>
          Proyectos en riesgo
        </h3>
        {proyectosEnRiesgo.length === 0 ? (
          <p className="text-muted">No hay proyectos en riesgo o atrasados.</p>
        ) : (
          proyectosEnRiesgo.map((p) => (
            <div key={p.id} className="flex-between" style={{ padding: "10px 0", borderTop: "1px solid var(--fk-gray)" }}>
              <div>
                <p style={{ fontWeight: 600, margin: 0 }}>{p.nombre}</p>
                <p className="text-muted" style={{ margin: "2px 0 0", fontSize: "0.82rem" }}>
                  Owner: {p.owner.nombre} · {p.areas.map((a) => AREAS_LABEL[a]).join(", ")}
                </p>
              </div>
              <span className={`fk-badge-estado fk-badge-estado-proyecto-${p.estado.toLowerCase()}`}>{ESTADOS_PROYECTO_LABEL[p.estado]}</span>
            </div>
          ))
        )}
        <div style={{ marginTop: 14 }}>
          <Link to="/fukutsu/proyectos" className="btn btn-secondary">
            Ver todos los proyectos
          </Link>
        </div>
      </div>
    </div>
  );
}
