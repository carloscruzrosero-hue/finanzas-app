import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { GraficoTendenciaIndicador } from "../../components/GraficoTendenciaIndicador";
import { AccionesPendientesPanel } from "../../components/AccionesPendientesPanel";
import { RiesgosPanel } from "../../components/RiesgosPanel";
import { usuarioActual } from "../../components/RutaProtegida";
import { iconoParaIndicador } from "../../utils/iconosFukutsu";
import { AREAS_LABEL, ESTADOS_ACCION_ABIERTOS } from "../../types/fukutsu";
import type { Action, Area, Indicator, IndicatorValue } from "../../types/fukutsu";
import { nombreMes } from "../../utils/formato";
import {
  calcularPctAvance,
  calcularPromedioYTD,
  calcularSemaforo,
  calcularVariacion,
  calcularVariacionInteranual,
  formatoIndicador,
  nombreMesCorto,
  SEMAFORO_LABEL,
  serieMensualCompleta,
  ultimoValorConDatos,
  valorDelMes,
} from "../../utils/indicadores";
import type { Semaforo, Variacion } from "../../utils/indicadores";

const HOY = new Date();
const ANIO_INICIO = 2025;
const TABS = ["tablero", "ingreso", "acciones", "riesgos"] as const;
type Tab = (typeof TABS)[number];

function tabInicial(valor: string | null): Tab {
  return (TABS as readonly string[]).includes(valor ?? "") ? (valor as Tab) : "tablero";
}

function mesAnterior(anio: number, mes: number): { anio: number; mes: number } {
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
}

export default function AreaPage() {
  const { area } = useParams<{ area: string }>();
  const areaValida = area as Area;
  const usuario = usuarioActual();
  const puedeEditar = !!usuario && (usuario.rol === "SUPERADMIN" || usuario.rol === "ADMIN" || (usuario.rol === "EDITOR" && usuario.areas.includes(areaValida)));
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState<Tab>(() => tabInicial(searchParams.get("tab")));
  const [indicadores, setIndicadores] = useState<Indicator[]>([]);
  const [valores, setValores] = useState<IndicatorValue[]>([]);
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [anioIngreso, setAnioIngreso] = useState(HOY.getFullYear());
  const [mesIngreso, setMesIngreso] = useState(HOY.getMonth() + 1);
  const [borrador, setBorrador] = useState<Record<number, { real: string; meta: string }>>({});
  const [guardandoId, setGuardandoId] = useState<number | null>(null);
  const [aplicandoMetaAnioId, setAplicandoMetaAnioId] = useState<number | null>(null);

  function cargar() {
    api
      .get<{ indicadores: Indicator[]; valores: IndicatorValue[] }>("/indicadores/valores", { params: { area: areaValida } })
      .then((res) => {
        setIndicadores(res.data.indicadores);
        setValores(res.data.valores);
      })
      .catch((err) => setError(mensajeError(err)));
    api
      .get<Action[]>("/acciones", { params: { area: areaValida } })
      .then((res) => setAcciones(res.data))
      .catch((err) => setError(mensajeError(err)));
  }

  useEffect(() => {
    setBorrador({});
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaValida]);

  const accionesAbiertas = acciones.filter((a) => ESTADOS_ACCION_ABIERTOS.includes(a.estado)).length;
  const accionesVencidas = acciones.filter((a) => a.vencida).length;

  // Resumen del área: en vez de atarlo al mes calendario actual (que normalmente todavía
  // no tiene dato cargado), toma el último mes con Real disponible de cada indicador, para
  // que el reporte gerencial refleje el cierre real más reciente, no un mes vacío.
  const resumenArea = useMemo(() => {
    let mesRef: { anio: number; mes: number } | null = null;
    const conteo: Record<Semaforo, number> = { verde: 0, amarillo: 0, rojo: 0, gris: 0 };
    type Destacado = { ind: Indicator; real: number; semaforo: Semaforo; pct: number; variacionMes: Variacion | null; variacionAnio: Variacion | null };
    let mejor: Destacado | null = null;
    let peor: Destacado | null = null;

    for (const ind of indicadores) {
      const ultimo = ultimoValorConDatos(valores, ind.id);
      const pct = calcularPctAvance(ultimo?.real ?? null, ultimo?.meta ?? ind.metaDefecto ?? null, ind.direccion);
      const semaforo = calcularSemaforo(pct, ind.umbralVerde, ind.umbralAmarillo);
      conteo[semaforo]++;

      if (ultimo && (!mesRef || ultimo.anio > mesRef.anio || (ultimo.anio === mesRef.anio && ultimo.mes > mesRef.mes))) {
        mesRef = { anio: ultimo.anio, mes: ultimo.mes };
      }
      if (pct !== null && ultimo?.real !== null && ultimo?.real !== undefined) {
        const anterior = mesAnterior(ultimo.anio, ultimo.mes);
        const valorAnterior = valorDelMes(valores, ind.id, anterior.anio, anterior.mes);
        const candidato: Destacado = {
          ind,
          real: ultimo.real,
          semaforo,
          pct,
          variacionMes: calcularVariacion(ultimo.real, valorAnterior?.real ?? null),
          variacionAnio: calcularVariacionInteranual(valores, ind.id, ultimo.anio, ultimo.mes),
        };
        if (!mejor || pct > mejor.pct) mejor = candidato;
        if (!peor || pct < peor.pct) peor = candidato;
      }
    }
    return { mesRef, conteo, mejor, peor };
  }, [indicadores, valores]);

  const totalIndicadores = indicadores.length;

  function fraseVariacion(v: Variacion | null, etiqueta: string): string {
    if (!v || v.pctCambio === null) return "";
    const signo = v.pctCambio >= 0 ? "+" : "";
    return ` (${signo}${v.pctCambio.toFixed(1)}% ${etiqueta})`;
  }

  // Párrafo de "reporte gerencial": consolida en una sola lectura lo que antes eran
  // varios indicadores sueltos (semáforos, acciones, mejor/peor desempeño).
  function construirNarrativa(): ReactNode[] {
    if (!resumenArea.mesRef) return [];
    const { conteo, mejor, peor } = resumenArea;
    const partes: ReactNode[] = [];
    partes.push(`${AREAS_LABEL[areaValida]} cierra ${nombreMes(resumenArea.mesRef.mes)} ${resumenArea.mesRef.anio} con `);
    partes.push(
      <strong key="verde" className="fk-num-ok">
        {conteo.verde} de {totalIndicadores}
      </strong>
    );
    partes.push(" indicadores en meta");
    if (conteo.rojo > 0) {
      partes.push(", ");
      partes.push(
        <strong key="rojo" className="fk-num-bad">
          {conteo.rojo} en estado crítico
        </strong>
      );
    } else if (conteo.amarillo > 0) {
      partes.push(", ");
      partes.push(
        <strong key="amarillo" className="fk-num-warn">
          {conteo.amarillo} en riesgo
        </strong>
      );
    }
    partes.push(". ");
    partes.push(<strong key="acciones">{accionesAbiertas} acciones abiertas</strong>);
    if (accionesVencidas > 0) {
      partes.push(", ");
      partes.push(
        <strong key="vencidas" className="fk-num-bad">
          {accionesVencidas} vencidas
        </strong>
      );
    }
    partes.push(". ");
    if (mejor) {
      partes.push(<strong key="mejor-nombre">{mejor.ind.nombre}</strong>);
      partes.push(" lidera con ");
      partes.push(
        <strong key="mejor-valor" className="fk-num-ok">
          {formatoIndicador(mejor.real, mejor.ind.unidad)}
        </strong>
      );
      partes.push(fraseVariacion(mejor.variacionMes, "vs mes anterior"));
      partes.push(fraseVariacion(mejor.variacionAnio, "interanual"));
      partes.push(". ");
    }
    if (peor && peor.semaforo !== "verde" && peor.ind.id !== mejor?.ind.id) {
      partes.push(<strong key="peor-nombre">{peor.ind.nombre}</strong>);
      partes.push(" requiere atención con ");
      partes.push(
        <strong key="peor-valor" className="fk-num-bad">
          {formatoIndicador(peor.real, peor.ind.unidad)}
        </strong>
      );
      partes.push(fraseVariacion(peor.variacionMes, "vs mes anterior"));
      partes.push(".");
    }
    return partes;
  }

  // +1 para poder cargar/ver metas del año siguiente antes de que empiece (p. ej. definir
  // las metas 2027 desde diciembre 2026, que es cuando se arma el presupuesto del año).
  const anios = useMemo(() => {
    const lista = [];
    for (let a = ANIO_INICIO; a <= HOY.getFullYear() + 1; a++) lista.push(a);
    return lista;
  }, []);

  function campoEditado(indicatorId: number, campo: "real" | "meta"): string {
    if (borrador[indicatorId]?.[campo] !== undefined) return borrador[indicatorId][campo];
    const existente = valorDelMes(valores, indicatorId, anioIngreso, mesIngreso);
    const valor = existente?.[campo];
    return valor === null || valor === undefined ? "" : String(valor);
  }

  function editar(indicatorId: number, campo: "real" | "meta", texto: string) {
    setBorrador((b) => {
      const actual = b[indicatorId] ?? { real: campoEditado(indicatorId, "real"), meta: campoEditado(indicatorId, "meta") };
      return { ...b, [indicatorId]: { ...actual, [campo]: texto } };
    });
  }

  async function guardar(indicatorId: number) {
    setError("");
    setExito("");
    setGuardandoId(indicatorId);
    const real = campoEditado(indicatorId, "real");
    const meta = campoEditado(indicatorId, "meta");
    try {
      await api.put("/indicadores/valores", {
        indicatorId,
        anio: anioIngreso,
        mes: mesIngreso,
        real: real === "" ? null : Number(real),
        meta: meta === "" ? null : Number(meta),
      });
      setExito("Valor guardado.");
      setBorrador((b) => {
        const copia = { ...b };
        delete copia[indicatorId];
        return copia;
      });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardandoId(null);
    }
  }

  // Aplica el valor de Meta actualmente escrito en la fila a los 12 meses del año
  // seleccionado — evita entrar mes a mes cuando la meta es la misma todo el año
  // (p. ej. definir de una vez las metas 2027 de un indicador).
  async function aplicarMetaAlAnio(ind: Indicator) {
    const meta = campoEditado(ind.id, "meta");
    if (meta === "") {
      setError("Escribe primero el valor de Meta para aplicarlo a los 12 meses.");
      return;
    }
    setError("");
    setExito("");
    setAplicandoMetaAnioId(ind.id);
    try {
      await api.put(`/indicadores/${ind.id}/meta-anual`, { anio: anioIngreso, meta: Number(meta) });
      setExito(`Meta aplicada a los 12 meses de ${anioIngreso} en "${ind.nombre}".`);
      setBorrador((b) => {
        const copia = { ...b };
        delete copia[ind.id];
        return copia;
      });
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setAplicandoMetaAnioId(null);
    }
  }

  if (!AREAS_LABEL[areaValida]) return <Alerta tipo="error" mensaje="Área no reconocida." />;

  const sinIndicadores = (
    <div className="fk-card">
      <p className="text-muted">
        Todavía no hay indicadores en el catálogo para esta área.
        {usuario && (usuario.rol === "SUPERADMIN" || usuario.rol === "ADMIN") && " Agrégalos desde Administración → Catálogo de indicadores."}
      </p>
    </div>
  );

  return (
    <div>
      <h2 className="fk-titulo">{AREAS_LABEL[areaValida]}</h2>
      <p className="fk-subtitulo">Tablero del mes y seguimiento mensual de indicadores.</p>

      {error && <Alerta tipo="error" mensaje={error} onClose={() => setError("")} />}
      {exito && <Alerta tipo="success" mensaje={exito} onClose={() => setExito("")} />}

      <div className="fk-tabs">
        <button className={`fk-tab ${tab === "tablero" ? "active" : ""}`} onClick={() => setTab("tablero")}>
          Tablero
        </button>
        <button className={`fk-tab ${tab === "ingreso" ? "active" : ""}`} onClick={() => setTab("ingreso")}>
          Ingreso de datos
        </button>
        <button className={`fk-tab ${tab === "acciones" ? "active" : ""}`} onClick={() => setTab("acciones")}>
          Acciones pendientes
        </button>
        <button className={`fk-tab ${tab === "riesgos" ? "active" : ""}`} onClick={() => setTab("riesgos")}>
          Riesgos
        </button>
      </div>

      {tab === "tablero" &&
        (indicadores.length === 0 ? (
          sinIndicadores
        ) : (
          <>
            <div className="fk-contador-acciones">
              <div className="fk-contador-item">
                <p className="fk-contador-valor">{accionesAbiertas}</p>
                <p className="fk-contador-label">Acciones abiertas</p>
              </div>
              <div className="fk-contador-item">
                <p className={`fk-contador-valor ${accionesVencidas > 0 ? "vencida" : ""}`}>{accionesVencidas}</p>
                <p className="fk-contador-label">Acciones vencidas</p>
              </div>
            </div>

            {resumenArea.mesRef ? (
              <div className="fk-reporte-gerencial">
                <p className="fk-reporte-eyebrow">Reporte gerencial · {AREAS_LABEL[areaValida]}</p>
                <p className="fk-reporte-subtitulo">
                  Corte seleccionado: {nombreMes(resumenArea.mesRef.mes)} {resumenArea.mesRef.anio} · datos a cierre de mes
                </p>
                <p className="fk-reporte-parrafo">{construirNarrativa()}</p>
              </div>
            ) : (
              <div className="fk-card">
                <p className="text-muted">Todavía no hay datos cargados para ningún indicador de esta área.</p>
              </div>
            )}

            <div className="fk-kpi-list">
              {indicadores.map((ind) => {
                const ultimo = ultimoValorConDatos(valores, ind.id);
                const mesRef = ultimo ? { anio: ultimo.anio, mes: ultimo.mes } : null;
                const anterior = mesRef ? mesAnterior(mesRef.anio, mesRef.mes) : null;
                const valorAnterior = anterior ? valorDelMes(valores, ind.id, anterior.anio, anterior.mes) : undefined;
                const pct = calcularPctAvance(ultimo?.real ?? null, ultimo?.meta ?? ind.metaDefecto ?? null, ind.direccion);
                const semaforo: Semaforo = calcularSemaforo(pct, ind.umbralVerde, ind.umbralAmarillo);
                const variacion = calcularVariacion(ultimo?.real ?? null, valorAnterior?.real ?? null);
                const anioYTD = mesRef?.anio ?? HOY.getFullYear();
                const ytd = calcularPromedioYTD(valores, ind.id, anioYTD);
                const serieCompleta = serieMensualCompleta(valores, ind.id, ANIO_INICIO, 1, HOY.getFullYear(), HOY.getMonth() + 1);

                const IconoIndicador = iconoParaIndicador(ind.nombre, ind.unidad);

                return (
                  <div className="fk-kpi-row" key={ind.id}>
                    <div className="fk-kpi-row-info">
                      <p className="fk-kpi-label">
                        <IconoIndicador size={18} /> {ind.nombre}
                      </p>
                      <div className="fk-kpi-row-valor-linea">
                        <span className="fk-kpi-valor">{formatoIndicador(ultimo?.real ?? null, ind.unidad)}</span>
                        <span className={`fk-semaforo fk-semaforo-${semaforo}`}>{SEMAFORO_LABEL[semaforo]}</span>
                      </div>
                      <p className="fk-kpi-meta">Meta: {formatoIndicador(ultimo?.meta ?? ind.metaDefecto ?? null, ind.unidad)}</p>
                      {variacion && (
                        <p className="fk-kpi-meta">
                          {variacion.diferencia >= 0 ? "↑" : "↓"} {formatoIndicador(Math.abs(variacion.diferencia), ind.unidad)} vs mes anterior
                        </p>
                      )}
                      <p className="fk-kpi-meta">Prom. YTD {anioYTD}: {formatoIndicador(ytd, ind.unidad)}</p>
                      {mesRef && (
                        <p className="fk-kpi-fecha-dato">Datos a {nombreMesCorto(mesRef.mes)} {mesRef.anio}</p>
                      )}
                    </div>
                    <div className="fk-kpi-row-grafico">
                      <GraficoTendenciaIndicador
                        valores={serieCompleta}
                        unidad={ind.unidad}
                        direccion={ind.direccion}
                        metaDefecto={ind.metaDefecto}
                        umbralVerde={ind.umbralVerde}
                        umbralAmarillo={ind.umbralAmarillo}
                        areas={ind.areas}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ))}

      {tab === "ingreso" &&
        (indicadores.length === 0 ? (
          sinIndicadores
        ) : (
          <div className="fk-card">
            <div className="flex-between" style={{ marginBottom: 14 }}>
              <h3 className="titulo-icono" style={{ margin: 0 }}>
                Ingreso de datos
              </h3>
              <div style={{ display: "flex", gap: 8 }}>
                <select value={mesIngreso} onChange={(e) => setMesIngreso(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {nombreMes(m)}
                    </option>
                  ))}
                </select>
                <select value={anioIngreso} onChange={(e) => setAnioIngreso(Number(e.target.value))}>
                  {anios.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {!puedeEditar && <p className="text-muted" style={{ marginBottom: 12 }}>Solo puedes ver estos datos; no tienes permiso para editarlos.</p>}

            <table className="fk-tabla-ingreso">
              <thead>
                <tr>
                  <th>Indicador</th>
                  <th>Real</th>
                  <th>Meta</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {indicadores.map((ind) => (
                  <tr key={ind.id}>
                    <td>
                      {ind.nombre} <span className="text-muted">({ind.unidad})</span>
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        disabled={!puedeEditar}
                        value={campoEditado(ind.id, "real")}
                        onChange={(e) => editar(ind.id, "real", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.01"
                        disabled={!puedeEditar}
                        value={campoEditado(ind.id, "meta")}
                        onChange={(e) => editar(ind.id, "meta", e.target.value)}
                      />
                    </td>
                    <td className="gap-sm">
                      {puedeEditar && (
                        <>
                          <button className="btn btn-secondary" disabled={guardandoId === ind.id} onClick={() => guardar(ind.id)}>
                            {guardandoId === ind.id ? "Guardando..." : "Guardar"}
                          </button>
                          <button
                            className="btn btn-secondary"
                            title={`Aplica la Meta escrita arriba a los 12 meses de ${anioIngreso}`}
                            disabled={aplicandoMetaAnioId === ind.id}
                            onClick={() => aplicarMetaAlAnio(ind)}
                          >
                            {aplicandoMetaAnioId === ind.id ? "Aplicando..." : `Meta todo ${anioIngreso}`}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === "acciones" && <AccionesPendientesPanel area={areaValida} indicadores={indicadores} puedeEditar={puedeEditar} />}
      {tab === "riesgos" && <RiesgosPanel area={areaValida} puedeEditar={puedeEditar} />}
    </div>
  );
}
