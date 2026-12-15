import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { api, mensajeError } from "../../services/api";
import { Alerta } from "../../components/Alerta";
import { GraficoTendenciaIndicador } from "../../components/GraficoTendenciaIndicador";
import { AccionesPendientesPanel } from "../../components/AccionesPendientesPanel";
import { usuarioActual } from "../../components/RutaProtegida";
import { AREAS_LABEL, ESTADOS_ACCION_ABIERTOS } from "../../types/fukutsu";
import type { Action, Area, Indicator, IndicatorValue } from "../../types/fukutsu";
import { nombreMes } from "../../utils/formato";
import {
  calcularPctAvance,
  calcularPromedioYTD,
  calcularSemaforo,
  calcularVariacion,
  formatoIndicador,
  nombreMesCorto,
  SEMAFORO_LABEL,
  serieMensualCompleta,
  ultimoValorConDatos,
  valorDelMes,
} from "../../utils/indicadores";
import type { Semaforo } from "../../utils/indicadores";

const HOY = new Date();
const ANIO_INICIO = 2025;

function mesAnterior(anio: number, mes: number): { anio: number; mes: number } {
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
}

export default function AreaPage() {
  const { area } = useParams<{ area: string }>();
  const areaValida = area as Area;
  const usuario = usuarioActual();
  const puedeEditar = !!usuario && (usuario.rol === "SUPERADMIN" || usuario.rol === "ADMIN" || (usuario.rol === "EDITOR" && usuario.areas.includes(areaValida)));

  const [tab, setTab] = useState<"tablero" | "ingreso" | "acciones">("tablero");
  const [indicadores, setIndicadores] = useState<Indicator[]>([]);
  const [valores, setValores] = useState<IndicatorValue[]>([]);
  const [acciones, setAcciones] = useState<Action[]>([]);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [anioIngreso, setAnioIngreso] = useState(HOY.getFullYear());
  const [mesIngreso, setMesIngreso] = useState(HOY.getMonth() + 1);
  const [borrador, setBorrador] = useState<Record<number, { real: string; meta: string }>>({});
  const [guardandoId, setGuardandoId] = useState<number | null>(null);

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
  // que los "highlights" de arriba reflejen el cierre real más reciente, no un mes vacío.
  const resumenArea = useMemo(() => {
    let mesRef: { anio: number; mes: number } | null = null;
    const conteo: Record<Semaforo, number> = { verde: 0, amarillo: 0, rojo: 0, gris: 0 };
    let mejor: { nombre: string; pct: number } | null = null;
    let peor: { nombre: string; pct: number } | null = null;

    for (const ind of indicadores) {
      const ultimo = ultimoValorConDatos(valores, ind.id);
      const pct = calcularPctAvance(ultimo?.real ?? null, ultimo?.meta ?? ind.metaDefecto ?? null, ind.direccion);
      conteo[calcularSemaforo(pct, ind.umbralVerde, ind.umbralAmarillo)]++;

      if (ultimo && (!mesRef || ultimo.anio > mesRef.anio || (ultimo.anio === mesRef.anio && ultimo.mes > mesRef.mes))) {
        mesRef = { anio: ultimo.anio, mes: ultimo.mes };
      }
      if (pct !== null) {
        if (!mejor || pct > mejor.pct) mejor = { nombre: ind.nombre, pct };
        if (!peor || pct < peor.pct) peor = { nombre: ind.nombre, pct };
      }
    }
    return { mesRef, conteo, mejor, peor };
  }, [indicadores, valores]);

  const anios = useMemo(() => {
    const lista = [];
    for (let a = ANIO_INICIO; a <= HOY.getFullYear(); a++) lista.push(a);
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
              <div className="fk-highlights">
                <h3 className="fk-highlights-titulo">Resumen — cierre de {nombreMes(resumenArea.mesRef.mes)} {resumenArea.mesRef.anio}</h3>
                <div className="fk-highlights-pills">
                  <span className="fk-semaforo fk-semaforo-verde">{resumenArea.conteo.verde} en meta</span>
                  <span className="fk-semaforo fk-semaforo-amarillo">{resumenArea.conteo.amarillo} en riesgo</span>
                  <span className="fk-semaforo fk-semaforo-rojo">{resumenArea.conteo.rojo} crítico</span>
                  <span className="fk-semaforo fk-semaforo-gris">{resumenArea.conteo.gris} sin datos</span>
                </div>
                {resumenArea.peor && resumenArea.peor.pct < 100 && (
                  <p className="fk-highlights-nota">
                    ⚠ Atención: <strong>{resumenArea.peor.nombre}</strong> ({Math.round(resumenArea.peor.pct)}% avance)
                  </p>
                )}
                {resumenArea.mejor && resumenArea.mejor.nombre !== resumenArea.peor?.nombre && (
                  <p className="fk-highlights-nota">
                    ✓ Mejor desempeño: <strong>{resumenArea.mejor.nombre}</strong> ({Math.round(resumenArea.mejor.pct)}% avance)
                  </p>
                )}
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

                return (
                  <div className="fk-kpi-row" key={ind.id}>
                    <div className="fk-kpi-row-info">
                      <p className="fk-kpi-label">{ind.nombre}</p>
                      <div className="fk-kpi-row-valor-linea">
                        <span className="fk-kpi-valor">{formatoIndicador(ultimo?.real ?? null, ind.unidad)}</span>
                        <span className={`fk-semaforo fk-semaforo-${semaforo}`}>
                          {pct !== null ? `${Math.round(pct)}% avance` : SEMAFORO_LABEL[semaforo]}
                        </span>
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
                      <GraficoTendenciaIndicador valores={serieCompleta} unidad={ind.unidad} />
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
                    <td>
                      {puedeEditar && (
                        <button className="btn btn-secondary" disabled={guardandoId === ind.id} onClick={() => guardar(ind.id)}>
                          {guardandoId === ind.id ? "Guardando..." : "Guardar"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {tab === "acciones" && <AccionesPendientesPanel area={areaValida} indicadores={indicadores} puedeEditar={puedeEditar} />}
    </div>
  );
}
