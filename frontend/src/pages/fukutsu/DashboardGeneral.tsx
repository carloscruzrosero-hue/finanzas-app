import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { IconoDependencia } from "../../components/IconosFukutsu";
import { DependenciasPorAreaDestino } from "../../components/DependenciasPorAreaDestino";
import { RiesgosDashboard } from "../../components/RiesgosDashboard";
import { GraficoTendenciaIndicador } from "../../components/GraficoTendenciaIndicador";
import { COLOR_SEMAFORO, GaugeOdometro } from "../../components/GaugeOdometro";
import { ICONO_AREA, iconoParaIndicador } from "../../utils/iconosFukutsu";
import { AREAS, AREAS_LABEL, ESTADOS_ACCION_ABIERTOS, ESTADOS_PROYECTO_EN_RIESGO, ESTADOS_PROYECTO_LABEL, textoDependencia } from "../../types/fukutsu";
import type { Action, Area, Indicator, IndicatorValue, Project, Riesgo } from "../../types/fukutsu";
import { nombreMes } from "../../utils/formato";
import {
  calcularPctAvance,
  calcularMetaYTDAlCorte,
  calcularPromedioYTDAlCorte,
  seriePromedioAcumulado,
  calcularSemaforo,
  calcularVariacion,
  formatoIndicador,
  mesAnterior,
  nombreMesCorto,
  SEMAFORO_LABEL,
  serieMensualCompleta,
  valorDelMes,
} from "../../utils/indicadores";
import type { Semaforo } from "../../utils/indicadores";

const HOY = new Date();
const ANIO_INICIO = 2025;

export default function DashboardGeneral() {
  const [indicadores, setIndicadores] = useState<Indicator[]>([]);
  const [valores, setValores] = useState<IndicatorValue[]>([]);
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [proyectos, setProyectos] = useState<Project[]>([]);
  const [riesgos, setRiesgos] = useState<Riesgo[]>([]);
  const [responsablesPorArea, setResponsablesPorArea] = useState<Record<Area, string[]>>({} as Record<Area, string[]>);
  const [error, setError] = useState("");
  const [filtroAnio, setFiltroAnio] = useState(HOY.getFullYear());
  const [filtroMes, setFiltroMes] = useState(HOY.getMonth() + 1);
  const [filtroInicializado, setFiltroInicializado] = useState(false);
  const [vistaDependencias, setVistaDependencias] = useState<"destino" | "equipo">("destino");
  const [tabAvance, setTabAvance] = useState<Area | "resumen">("resumen");
  const [alertaAbierta, setAlertaAbierta] = useState<"criticos" | "riesgo" | "pendientes" | "vencidas" | "riesgosAltos" | null>(null);

  // El mes calendario actual casi nunca tiene dato cargado todavía, así que en vez de
  // abrir el filtro ahí, lo inicializamos una sola vez en el último mes que sí tiene
  // algún Real registrado en cualquier indicador (mismo criterio que ya usa AreaPage
  // para su "mesRef"), y de ahí en adelante el usuario controla el filtro libremente.
  useEffect(() => {
    if (filtroInicializado || valores.length === 0) return;
    // for...of (no closure) en vez de .forEach: reasignar un `let` dentro del callback
    // de forEach hace que TS pierda el narrowing de masReciente al salir del callback
    // (lo sigue tratando como null) — un gotcha conocido del control-flow analysis.
    let masReciente: { anio: number; mes: number } | null = null;
    for (const v of valores) {
      if (v.real === null || v.real === undefined) continue;
      if (!masReciente || v.anio > masReciente.anio || (v.anio === masReciente.anio && v.mes > masReciente.mes)) {
        masReciente = { anio: v.anio, mes: v.mes };
      }
    }
    if (masReciente) {
      setFiltroAnio(masReciente.anio);
      setFiltroMes(masReciente.mes);
    }
    setFiltroInicializado(true);
  }, [valores, filtroInicializado]);

  const anios = useMemo(() => {
    const lista: number[] = [];
    for (let a = ANIO_INICIO; a <= HOY.getFullYear() + 1; a++) lista.push(a);
    return lista;
  }, []);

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
    api
      .get<Riesgo[]>("/riesgos")
      .then((res) => setRiesgos(res.data))
      .catch((err) => setError(mensajeError(err)));
    api
      .get<Record<Area, string[]>>("/indicadores/responsables")
      .then((res) => setResponsablesPorArea(res.data))
      .catch((err) => setError(mensajeError(err)));
  }, []);

  // Un gauge por indicador (nunca un promedio entre indicadores: mezclar % de avance
  // de métricas con escalas y direcciones distintas en un solo número no tiene lectura
  // correcta — cada indicador se muestra con su propio valor real), leído del mes y año
  // que el usuario eligió en el filtro de la sección.
  function resumenArea(area: Area) {
    const indicadoresArea = indicadores.filter((i) => i.areas.includes(area));
    const indicadoresGauges = indicadoresArea.map((ind) => {
      const valorMes = valorDelMes(valores, ind.id, filtroAnio, filtroMes);
      const real = valorMes?.real ?? null;
      const meta = valorMes?.meta ?? ind.metaDefecto ?? null;
      const pct = calcularPctAvance(real, meta, ind.direccion);
      const semaforo = calcularSemaforo(pct, ind.umbralVerde, ind.umbralAmarillo);
      return { nombre: ind.nombre, pct, semaforo, real, meta, unidad: ind.unidad };
    });

    const accionesArea = acciones.filter((a) => a.area === area);
    const abiertas = accionesArea.filter((a) => ESTADOS_ACCION_ABIERTOS.includes(a.estado)).length;
    const vencidas = accionesArea.filter((a) => a.vencida).length;

    return { indicadoresArea, indicadoresGauges, abiertas, vencidas, totalIndicadores: indicadoresArea.length };
  }

  const resumenes = AREAS.map((area) => ({ area, r: resumenArea(area) }));

  // Resumen del mes elegido: cada indicador activo una sola vez (aunque sea compartido
  // entre áreas), clasificado por su semáforo de ese mes. "Sin dato" = no tiene Real (o
  // Meta) cargado para ese mes: es lo que está pendiente de reportar.
  const alertasMes = (() => {
    const grupos: Record<Semaforo, { id: number; nombre: string; areas: Area[]; pct: number | null; real: number | null; meta: number | null; unidad: string }[]> = {
      rojo: [],
      amarillo: [],
      gris: [],
      verde: [],
    };
    for (const ind of indicadores) {
      if (!ind.activo) continue;
      const valorMes = valorDelMes(valores, ind.id, filtroAnio, filtroMes);
      const real = valorMes?.real ?? null;
      const meta = valorMes?.meta ?? ind.metaDefecto ?? null;
      const pct = calcularPctAvance(real, meta, ind.direccion);
      grupos[calcularSemaforo(pct, ind.umbralVerde, ind.umbralAmarillo)].push({ id: ind.id, nombre: ind.nombre, areas: ind.areas, pct, real, meta, unidad: ind.unidad });
    }
    grupos.rojo.sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
    grupos.amarillo.sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));
    return grupos;
  })();
  const accionesVencidasLista = acciones.filter((a) => a.vencida);
  const riesgosVigentes = riesgos.filter((r) => r.estado !== "CERRADO");
  const riesgosAltosVigentes = riesgosVigentes.filter((r) => r.nivel === "ALTO");

  const proyectosEnRiesgo = proyectos.filter((p) => ESTADOS_PROYECTO_EN_RIESGO.includes(p.estado));

  const totalAbiertas = acciones.filter((a) => ESTADOS_ACCION_ABIERTOS.includes(a.estado)).length;
  const totalVencidas = acciones.filter((a) => a.vencida).length;

  const dependenciasPorArea = AREAS.map((area) => ({
    area,
    acciones: acciones.filter((a) => a.area === area && a.dependencias.length > 0),
  })).filter((g) => g.acciones.length > 0);

  return (
    <div>
      <div className="flex-between" style={{ alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h2 className="fk-titulo">Dashboard general</h2>
          <p className="fk-subtitulo">Reporte gerencial consolidado: avance por área, acciones, dependencias y proyectos en riesgo.</p>
        </div>
        <div className="fk-dashboard-filtro-mes">
          <span className="text-muted">Mes de análisis</span>
          <select value={filtroMes} onChange={(e) => setFiltroMes(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {nombreMes(m)}
              </option>
            ))}
          </select>
          <select value={filtroAnio} onChange={(e) => setFiltroAnio(Number(e.target.value))}>
            {anios.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}

      <div className="fk-resumen-ejecutivo">
        <div className={`fk-stat-tile fk-stat-tile-${totalVencidas > 0 ? "rojo" : "verde"}`}>
          <p className="fk-stat-tile-valor">{totalVencidas}</p>
          <p className="fk-stat-tile-label">Acciones vencidas</p>
        </div>
        <div className={`fk-stat-tile fk-stat-tile-${proyectosEnRiesgo.length > 0 ? "amarillo" : "verde"}`}>
          <p className="fk-stat-tile-valor">{proyectosEnRiesgo.length}</p>
          <p className="fk-stat-tile-label">Proyectos en riesgo</p>
        </div>
        <div className="fk-stat-tile fk-stat-tile-en-curso">
          <p className="fk-stat-tile-valor">{totalAbiertas}</p>
          <p className="fk-stat-tile-label">Acciones abiertas</p>
        </div>
        <div className={`fk-stat-tile fk-stat-tile-${riesgosAltosVigentes.length > 0 ? "rojo" : riesgosVigentes.length > 0 ? "amarillo" : "verde"}`}>
          <p className="fk-stat-tile-valor">{riesgosVigentes.length}</p>
          <p className="fk-stat-tile-label">
            Riesgos / Auditoría abiertos · {riesgos.length - riesgosVigentes.length} cerrados
          </p>
        </div>
      </div>

      <div className="fk-card fk-alertas-mes">
        <h3 className="titulo-icono" style={{ marginTop: 0 }}>
          Puntos de atención · {nombreMes(filtroMes)} {filtroAnio}
        </h3>
        <div className="fk-alertas-grid">
          <button type="button" className="fk-alerta-grupo fk-alerta-grupo-rojo" onClick={() => setAlertaAbierta("criticos")}>
            <p className="fk-alerta-grupo-titulo">
              <span className="fk-alerta-icono" aria-hidden="true">!</span> No cumplen la meta ({alertasMes.rojo.length})
            </p>
          </button>
          <button type="button" className="fk-alerta-grupo fk-alerta-grupo-amarillo" onClick={() => setAlertaAbierta("riesgo")}>
            <p className="fk-alerta-grupo-titulo">
              <span className="fk-alerta-icono" aria-hidden="true">▲</span> En riesgo ({alertasMes.amarillo.length})
            </p>
          </button>
          <button type="button" className="fk-alerta-grupo fk-alerta-grupo-gris" onClick={() => setAlertaAbierta("pendientes")}>
            <p className="fk-alerta-grupo-titulo">
              <span className="fk-alerta-icono" aria-hidden="true">…</span> Pendientes de reportar ({alertasMes.gris.length})
            </p>
          </button>
          <button type="button" className="fk-alerta-grupo fk-alerta-grupo-rojo" onClick={() => setAlertaAbierta("vencidas")}>
            <p className="fk-alerta-grupo-titulo">
              <span className="fk-alerta-icono" aria-hidden="true">!</span> Acciones vencidas ({accionesVencidasLista.length})
            </p>
          </button>
          <button type="button" className="fk-alerta-grupo fk-alerta-grupo-rojo" onClick={() => setAlertaAbierta("riesgosAltos")}>
            <p className="fk-alerta-grupo-titulo">
              <span className="fk-alerta-icono" aria-hidden="true">!</span> Riesgos / Auditoría de nivel alto ({riesgosAltosVigentes.length})
            </p>
          </button>
        </div>
        <p className="text-muted" style={{ margin: "10px 0 0", fontSize: "0.78rem" }}>
          {alertasMes.verde.length} indicador(es) en meta este mes. Las acciones vencidas son las de hoy, sin importar el mes elegido.
        </p>
      </div>

      {alertaAbierta && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setAlertaAbierta(null)}>
          <div className="fk-modal" role="dialog" aria-modal="true">
            <div className="fk-modal-header">
              <h3>
                {alertaAbierta === "criticos" && `No cumplen la meta (${alertasMes.rojo.length})`}
                {alertaAbierta === "riesgo" && `En riesgo (${alertasMes.amarillo.length})`}
                {alertaAbierta === "pendientes" && `Pendientes de reportar (${alertasMes.gris.length})`}
                {alertaAbierta === "vencidas" && `Acciones vencidas (${accionesVencidasLista.length})`}
                {alertaAbierta === "riesgosAltos" && `Riesgos / Auditoría de nivel alto (${riesgosAltosVigentes.length})`}
              </h3>
              <button type="button" className="fk-modal-cerrar" title="Cerrar" onClick={() => setAlertaAbierta(null)}>
                ×
              </button>
            </div>
            <div className="fk-modal-body">
              {alertaAbierta === "criticos" &&
                (alertasMes.rojo.length === 0 ? (
                  <p className="text-muted fk-alerta-vacia">Ningún indicador en estado crítico.</p>
                ) : (
                  alertasMes.rojo.map((k) => (
                    <div className="fk-alerta-item" key={k.id}>
                      <span className="fk-alerta-nombre">{k.nombre}</span>
                      <span className="fk-alerta-detalle">
                        {k.areas.map((a) => AREAS_LABEL[a]).join(", ")} · Meta {formatoIndicador(k.meta, k.unidad)} · Real {formatoIndicador(k.real, k.unidad)}
                        {k.pct !== null && ` · ${Math.round(k.pct)}%`}
                      </span>
                    </div>
                  ))
                ))}
              {alertaAbierta === "riesgo" &&
                (alertasMes.amarillo.length === 0 ? (
                  <p className="text-muted fk-alerta-vacia">Ningún indicador en riesgo.</p>
                ) : (
                  alertasMes.amarillo.map((k) => (
                    <div className="fk-alerta-item" key={k.id}>
                      <span className="fk-alerta-nombre">{k.nombre}</span>
                      <span className="fk-alerta-detalle">
                        {k.areas.map((a) => AREAS_LABEL[a]).join(", ")} · Meta {formatoIndicador(k.meta, k.unidad)} · Real {formatoIndicador(k.real, k.unidad)}
                        {k.pct !== null && ` · ${Math.round(k.pct)}%`}
                      </span>
                    </div>
                  ))
                ))}
              {alertaAbierta === "pendientes" &&
                (alertasMes.gris.length === 0 ? (
                  <p className="text-muted fk-alerta-vacia">Todos los indicadores tienen dato este mes.</p>
                ) : (
                  alertasMes.gris.map((k) => (
                    <div className="fk-alerta-item" key={k.id}>
                      <span className="fk-alerta-nombre">{k.nombre}</span>
                      <span className="fk-alerta-detalle">
                        {k.areas.map((a) => AREAS_LABEL[a]).join(", ")} · {k.meta === null ? "sin meta" : "sin real"} cargado
                      </span>
                    </div>
                  ))
                ))}
              {alertaAbierta === "vencidas" &&
                (accionesVencidasLista.length === 0 ? (
                  <p className="text-muted fk-alerta-vacia">No hay acciones vencidas.</p>
                ) : (
                  accionesVencidasLista.map((a) => (
                    <div className="fk-alerta-item" key={a.id}>
                      <Link className="fk-alerta-nombre" to={`/fukutsu/areas/${a.area}?tab=acciones`} onClick={() => setAlertaAbierta(null)}>
                        {a.titulo}
                      </Link>
                      <span className="fk-alerta-detalle">
                        {AREAS_LABEL[a.area]} · {a.responsable}
                        {a.fechaCompromiso && ` · compromiso ${new Date(a.fechaCompromiso).toLocaleDateString("es-EC")}`}
                      </span>
                    </div>
                  ))
                ))}
              {alertaAbierta === "riesgosAltos" &&
                (riesgosAltosVigentes.length === 0 ? (
                  <p className="text-muted fk-alerta-vacia">No hay riesgos ni hallazgos de auditoría de nivel alto vigentes.</p>
                ) : (
                  riesgosAltosVigentes.map((r) => (
                    <div className="fk-alerta-item" key={r.id}>
                      <Link className="fk-alerta-nombre" to={`/fukutsu/areas/${r.area}?tab=riesgos`} onClick={() => setAlertaAbierta(null)}>
                        {r.titulo}
                      </Link>
                      <span className="fk-alerta-detalle">
                        {AREAS_LABEL[r.area]} · {r.responsable} · {r.acciones.length === 0 ? "sin acciones de mitigación" : `${r.acciones.length} acción(es) de mitigación`}
                      </span>
                    </div>
                  ))
                ))}
            </div>
          </div>
        </div>
      )}

      <p className="fk-frase-motivadora">La eficiencia operativa se construye todos los días: en cada indicador al día, cada acción cerrada a tiempo y cada proyecto cumplido.</p>

      <div className="fk-card">
        <div className="flex-between" style={{ marginBottom: 14 }}>
          <h3 className="titulo-icono" style={{ margin: 0 }}>
            Avance por área
          </h3>
          <span className="text-muted" style={{ fontSize: "0.85rem" }}>
            {nombreMes(filtroMes)} {filtroAnio}
          </span>
        </div>
        <div className="fk-tabs">
          <button type="button" className={`fk-tab ${tabAvance === "resumen" ? "active" : ""}`} onClick={() => setTabAvance("resumen")}>
            Resumen
          </button>
          {AREAS.map((area) => {
            const IconoArea = ICONO_AREA[area];
            return (
              <button
                type="button"
                key={area}
                className={`fk-tab ${tabAvance === area ? "active" : ""}`}
                onClick={() => setTabAvance(area)}
              >
                <IconoArea size={14} /> {AREAS_LABEL[area]}
              </button>
            );
          })}
        </div>
        <div className="fk-avance-areas">
          {resumenes
            .filter(({ area }) => tabAvance === "resumen" || area === tabAvance)
            .map(({ area, r }) => {
            const IconoArea = ICONO_AREA[area];
            const responsables = responsablesPorArea[area] ?? [];
            return (
              <div className="fk-avance-area-fila" key={area}>
                <div className="flex-between fk-avance-area-encabezado">
                  <div className="fk-avance-area-identidad">
                    <Link to={`/fukutsu/areas/${area}`} className="fk-avance-area-titulo">
                      <IconoArea size={16} /> {AREAS_LABEL[area]}
                    </Link>
                    {responsables.length > 0 && <span className="fk-avance-area-responsable">{responsables.join(", ")}</span>}
                  </div>
                  <p className="fk-avance-area-acciones">
                    {r.abiertas} abiertas
                    {r.vencidas > 0 && <span className="vencida"> · {r.vencidas} vencidas</span>}
                  </p>
                </div>

                {r.totalIndicadores === 0 ? (
                  <p className="text-muted" style={{ margin: 0 }}>
                    Sin indicadores en el catálogo.
                  </p>
                ) : tabAvance === area ? null : (
                  // Velocímetros solo en "Resumen"; en la pestaña del área va el detalle por indicador.
                  <div className="fk-gauges-fila">
                    {r.indicadoresGauges.map((k) => (
                      <div className="fk-gauge-item" key={k.nombre}>
                        <GaugeOdometro
                          pct={k.pct}
                          semaforo={k.semaforo}
                          valorTexto={k.pct === null ? "—" : `${Math.min(100, Math.round(k.pct))}%`}
                          etiqueta={k.nombre}
                          size={92}
                        />
                        <p className="fk-gauge-meta-real">
                          <span className="fk-gauge-meta">Meta {formatoIndicador(k.meta, k.unidad)}</span>
                          {" · "}
                          <span className="fk-gauge-real" style={{ color: COLOR_SEMAFORO[k.semaforo] }}>
                            Real {formatoIndicador(k.real, k.unidad)}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tendencia histórica: solo en la pestaña de una sola área (no en
                    Resumen, para no apilar el historico de las 6 areas de una vez) —
                    mismo patrón (variación interanual + real/meta + tooltip) que ya usa
                    AreaPage, reutilizado tal cual en vez de duplicar el grafico. */}
                {tabAvance === area && r.indicadoresArea.length > 0 && (
                  <div className="fk-kpi-list" style={{ marginTop: 16 }}>
                    {r.indicadoresArea.map((ind) => {
                      // Todo con corte al mes elegido en "Mes de análisis": el valor del mes,
                      // la variación, el promedio del año y el histórico llegan hasta ahí.
                      const valorCorte = valorDelMes(valores, ind.id, filtroAnio, filtroMes);
                      const realMes = valorCorte?.real ?? null;
                      const metaMes = valorCorte?.meta ?? ind.metaDefecto ?? null;
                      const anterior = mesAnterior(filtroAnio, filtroMes);
                      const valorAnterior = valorDelMes(valores, ind.id, anterior.anio, anterior.mes);
                      const semaforoMes = calcularSemaforo(calcularPctAvance(realMes, metaMes, ind.direccion), ind.umbralVerde, ind.umbralAmarillo);
                      const variacion = calcularVariacion(realMes, valorAnterior?.real ?? null);
                      const ytd = calcularPromedioYTDAlCorte(valores, ind.id, filtroAnio, filtroMes);
                      const metaYtd = calcularMetaYTDAlCorte(valores, ind.id, filtroAnio, filtroMes, ind.metaDefecto ?? null);
                      const semaforoYtd = calcularSemaforo(calcularPctAvance(ytd, metaYtd, ind.direccion), ind.umbralVerde, ind.umbralAmarillo);
                      const serieCorte = serieMensualCompleta(valores, ind.id, ANIO_INICIO, 1, filtroAnio, filtroMes);
                      const seriePromedio = seriePromedioAcumulado(serieCorte, ind.metaDefecto ?? null);
                      const mesTexto = `${nombreMesCorto(filtroMes)} ${filtroAnio}`;
                      const rangoYtd = filtroMes === 1 ? mesTexto : `Ene–${mesTexto}`;
                      const IconoIndicador = iconoParaIndicador(ind.nombre, ind.unidad);
                      const mejoraVariacion =
                        variacion && (ind.direccion === "MAS_ALTO_MEJOR" ? variacion.diferencia >= 0 : variacion.diferencia <= 0);
                      return (
                        <div className="fk-kpi-indicador" key={ind.id}>
                          <p className="fk-kpi-label">
                              <IconoIndicador size={18} /> {ind.nombre}
                            </p>
                          <div className="fk-kpi-row fk-kpi-row-amplio">
                            <div className="fk-kpi-row-info">
                              <div className="fk-kpi-bloque">
                                <p className="fk-kpi-bloque-titulo">Resultado {mesTexto}</p>
                                <div className="fk-kpi-row-valor-linea">
                                  <span className="fk-kpi-valor-grande" style={{ color: realMes === null ? undefined : COLOR_SEMAFORO[semaforoMes] }}>
                                    {formatoIndicador(realMes, ind.unidad)}
                                  </span>
                                  <span className={`fk-semaforo fk-semaforo-${semaforoMes}`}>{SEMAFORO_LABEL[semaforoMes]}</span>
                                </div>
                                <p className="fk-kpi-meta-grande">
                                  Meta {mesTexto}: <strong>{formatoIndicador(metaMes, ind.unidad)}</strong>
                                </p>
                                {variacion && (
                                  <p className={`fk-kpi-meta ${mejoraVariacion ? "fk-var-sube" : "fk-var-baja"}`}>
                                    {variacion.diferencia >= 0 ? "↑" : "↓"} {formatoIndicador(Math.abs(variacion.diferencia), ind.unidad)} vs{" "}
                                    {nombreMesCorto(anterior.mes)} {anterior.anio}
                                  </p>
                                )}
                              </div>

                            </div>
                            <div className="fk-kpi-row-grafico">
                              <p className="fk-grafico-titulo">Histórico mensual · al corte {mesTexto}</p>
                              <GraficoTendenciaIndicador
                                valores={serieCorte}
                                unidad={ind.unidad}
                                direccion={ind.direccion}
                                metaDefecto={ind.metaDefecto}
                                umbralVerde={ind.umbralVerde}
                                umbralAmarillo={ind.umbralAmarillo}
                                areas={ind.areas}
                              />
                            </div>
                          </div>
                          <div className="fk-kpi-row fk-kpi-row-amplio">
                            <div className="fk-kpi-row-info">
                              <div className="fk-kpi-bloque">
                                <p className="fk-kpi-bloque-titulo">Promedio YTD {rangoYtd}</p>
                                <div className="fk-kpi-row-valor-linea">
                                  <span className="fk-kpi-valor-grande" style={{ color: ytd === null ? undefined : COLOR_SEMAFORO[semaforoYtd] }}>
                                    {formatoIndicador(ytd, ind.unidad)}
                                  </span>
                                  <span className={`fk-semaforo fk-semaforo-${semaforoYtd}`}>{SEMAFORO_LABEL[semaforoYtd]}</span>
                                </div>
                                <p className="fk-kpi-meta-grande">
                                  Meta YTD {rangoYtd}: <strong>{formatoIndicador(metaYtd, ind.unidad)}</strong>
                                </p>
                              </div>
                            </div>
                            <div className="fk-kpi-row-grafico">
                              <p className="fk-grafico-titulo">
                                Evolución del promedio YTD (acumulado de enero a cada mes; se reinicia cada año · eje ajustado al rango)
                              </p>
                              <GraficoTendenciaIndicador
                                valores={seriePromedio}
                                unidad={ind.unidad}
                                direccion={ind.direccion}
                                metaDefecto={ind.metaDefecto}
                                umbralVerde={ind.umbralVerde}
                                umbralAmarillo={ind.umbralAmarillo}
                                areas={ind.areas}
                                mostrarVariacion={false}
                                etiquetaReal="Prom. YTD"
                                etiquetaMeta="Meta YTD"
                                ajustarEscala
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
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
        <div className="flex-between" style={{ marginBottom: 14, gap: 10, flexWrap: "wrap" }}>
          <h3 className="titulo-icono" style={{ margin: 0 }}>
            Dependencias entre equipos
          </h3>
          <div className="fk-vista-toggle">
            <button type="button" className={vistaDependencias === "destino" ? "active" : ""} onClick={() => setVistaDependencias("destino")}>
              Por área de la que dependemos
            </button>
            <button type="button" className={vistaDependencias === "equipo" ? "active" : ""} onClick={() => setVistaDependencias("equipo")}>
              Por equipo
            </button>
          </div>
        </div>
        {vistaDependencias === "destino" ? (
          <DependenciasPorAreaDestino acciones={acciones} />
        ) : dependenciasPorArea.length === 0 ? (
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
                      <strong>{a.titulo}</strong> ({a.responsable}) — {a.dependencias.map(textoDependencia).join(", ")}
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
          Riesgos / Auditoría
        </h3>
        <RiesgosDashboard riesgos={riesgos} />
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
