import type { DireccionIndicador, IndicatorValue } from "../types/fukutsu";
import { calcularPctAvance, calcularSemaforo, formatoIndicador, nombreMesCorto } from "../utils/indicadores";
import type { Semaforo } from "../utils/indicadores";

interface Props {
  valores: IndicatorValue[];
  unidad: string;
  direccion: DireccionIndicador;
  metaDefecto: number | null;
  umbralVerde: number;
  umbralAmarillo: number;
}

// Mismos colores que el semáforo del resto de la app (.fk-semaforo-*) — el estado de
// cumplimiento es un color de "status", reservado, no una paleta categórica nueva.
const COLOR_SEMAFORO: Record<Semaforo, string> = {
  verde: "#16a34a",
  amarillo: "#b45309",
  rojo: "#dc2626",
  gris: "#cbd5e1",
};

// Con series largas una etiqueta por barra se amontona e ilegible — se muestran solo
// hasta este número de meses; con más, la tabla de abajo sigue dando el dato exacto.
const MAX_BARRAS_CON_ETIQUETA = 14;

// Formato ejecutivo: arriba la variación interanual (mismo mes, año anterior) como
// lollipop; abajo el Real del mes como barra coloreada por estado de cumplimiento
// (no por el valor en sí — el color es "semáforo", igual que el resto del tablero),
// con la Meta como línea de referencia punteada.
export function GraficoTendenciaIndicador({ valores, unidad, direccion, metaDefecto, umbralVerde, umbralAmarillo }: Props) {
  const conDatos = valores.filter((v) => v.real !== null || v.meta !== null);
  if (conDatos.length === 0) return <p className="text-muted">Sin datos para graficar todavía.</p>;

  const n = valores.length;
  const ANCHO = 100;
  const anchoPaso = ANCHO / n;
  const xCentro = (i: number) => anchoPaso * i + anchoPaso / 2;

  const mostrarEtiquetas = conDatos.length <= MAX_BARRAS_CON_ETIQUETA;

  // --- Panel de línea (Real por mes, punto coloreado por semáforo; Meta = línea punteada) ---
  const ALTO_BARRAS = 56;
  const MARGEN_INF = 10;
  const MARGEN_SUP = mostrarEtiquetas ? 12 : 6;
  const baseY = ALTO_BARRAS - MARGEN_INF;
  const alturaUtil = ALTO_BARRAS - MARGEN_INF - MARGEN_SUP;

  const todosLosValores = valores.flatMap((v) => [v.real, v.meta]).filter((v): v is number => v !== null);
  const maxValor = Math.max(1, ...todosLosValores);
  const minValor = Math.min(0, ...todosLosValores);
  const rango = maxValor - minValor || 1;
  const escalaY = (valor: number) => baseY - ((valor - minValor) / rango) * alturaUtil;

  function semaforoDe(v: IndicatorValue): Semaforo {
    const pct = calcularPctAvance(v.real, v.meta ?? metaDefecto, direccion);
    return calcularSemaforo(pct, umbralVerde, umbralAmarillo);
  }

  const puntosMeta = valores
    .map((v, i) => (v.meta !== null ? `${xCentro(i)},${escalaY(v.meta)}` : null))
    .filter((p): p is string => p !== null)
    .join(" ");

  const puntosReal = valores
    .map((v, i) => (v.real !== null ? `${xCentro(i)},${escalaY(v.real)}` : null))
    .filter((p): p is string => p !== null)
    .join(" ");

  const MAX_ETIQUETAS_MES = 8;
  const pasoEtiquetaMes = Math.max(1, Math.ceil(n / MAX_ETIQUETAS_MES));
  const mesesEtiquetados = new Set(valores.map((_, i) => i).filter((i) => i % pasoEtiquetaMes === 0 || i === n - 1));

  // --- Panel superior: variación interanual (mismo mes, año anterior) ---
  function realMismoMesAnioAnterior(v: IndicatorValue): number | null {
    const anterior = valores.find((w) => w.anio === v.anio - 1 && w.mes === v.mes);
    return anterior?.real ?? null;
  }
  function esMejora(actual: number, anterior: number): boolean {
    return direccion === "MAS_ALTO_MEJOR" ? actual >= anterior : actual <= anterior;
  }

  const variaciones = valores
    .map((v, i) => {
      if (v.real === null) return null;
      const py = realMismoMesAnioAnterior(v);
      if (py === null || py === 0) return null;
      const pctCambio = ((v.real - py) / Math.abs(py)) * 100;
      return { i, pctCambio, mejora: esMejora(v.real, py) };
    })
    .filter((x): x is { i: number; pctCambio: number; mejora: boolean } => x !== null);

  const ALTO_VAR = 26;
  const baseYVar = ALTO_VAR / 2;
  const maxAbsPct = Math.max(10, ...variaciones.map((v) => Math.abs(v.pctCambio)));
  const escalaYVar = (pct: number) => baseYVar - (pct / maxAbsPct) * (baseYVar - 5);

  return (
    <div className="fk-grafico-ejecutivo">
      {variaciones.length > 0 && (
        <div className="fk-grafico-var">
          <p className="fk-grafico-var-titulo">Variación interanual (mismo mes, año anterior)</p>
          <div className="fk-grafico-var-cuerpo">
            <svg viewBox={`0 0 ${ANCHO} ${ALTO_VAR}`} preserveAspectRatio="none" className="fk-grafico-var-svg" role="img" aria-label="Variación interanual por mes">
              <line x1={0} y1={baseYVar} x2={ANCHO} y2={baseYVar} stroke="#e2e8f0" strokeWidth={0.4} />
              {variaciones.map(({ i, pctCambio, mejora }) => {
                const x = xCentro(i);
                const y = escalaYVar(pctCambio);
                const color = mejora ? "#16a34a" : "#dc2626";
                return (
                  <g key={i}>
                    <line x1={x} y1={baseYVar} x2={x} y2={y} stroke={color} strokeWidth={0.8} />
                    <circle cx={x} cy={y} r={1.4} fill={color}>
                      <title>
                        {`${nombreMesCorto(valores[i].mes)} ${valores[i].anio} — ${pctCambio >= 0 ? "+" : ""}${pctCambio.toFixed(1)}% vs mismo mes año anterior`}
                      </title>
                    </circle>
                  </g>
                );
              })}
            </svg>
            {mostrarEtiquetas && (
              <div className="fk-grafico-var-etiquetas">
                {variaciones.map(({ i, pctCambio, mejora }) => (
                  <span
                    key={i}
                    className={mejora ? "fk-var-sube" : "fk-var-baja"}
                    style={
                      pctCambio >= 0
                        ? { left: `${xCentro(i)}%`, bottom: "52%" }
                        : { left: `${xCentro(i)}%`, top: "52%" }
                    }
                  >
                    {pctCambio >= 0 ? "+" : ""}
                    {Math.round(pctCambio)}%
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grafico-evolutivo">
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO_BARRAS}`}
          preserveAspectRatio="none"
          className="grafico-svg"
          role="img"
          aria-label="Real mensual por estado de cumplimiento, con meta de referencia"
        >
          <line x1={0} y1={baseY} x2={ANCHO} y2={baseY} stroke="#e2e8f0" strokeWidth={0.3} />
          <polyline points={puntosMeta} fill="none" stroke="#174b82" strokeWidth={0.6} strokeDasharray="2,1.4" />
          <polyline points={puntosReal} fill="none" stroke="#94a3b8" strokeWidth={0.6} />
          {valores.map((v, i) =>
            v.real !== null ? (
              <circle key={`punto-${i}`} cx={xCentro(i)} cy={escalaY(v.real)} r={1.6} fill={COLOR_SEMAFORO[semaforoDe(v)]} stroke="#fff" strokeWidth={0.4}>
                <title>{`${nombreMesCorto(v.mes)} ${v.anio} — Real: ${formatoIndicador(v.real, unidad)}`}</title>
              </circle>
            ) : null
          )}
        </svg>
        {mostrarEtiquetas && (
          <div className="fk-grafico-barras-etiquetas">
            {valores.map((v, i) =>
              v.real !== null ? (
                <span key={`valor-${i}`} style={{ left: `${xCentro(i)}%`, top: `${(escalaY(v.real) / ALTO_BARRAS) * 100}%` }}>
                  {formatoIndicador(v.real, unidad)}
                </span>
              ) : null
            )}
          </div>
        )}
        <div className="fk-grafico-ejes">
          {valores.map((v, i) =>
            mesesEtiquetados.has(i) ? (
              <span key={`label-${v.anio}-${v.mes}`} style={{ left: `${xCentro(i)}%` }}>
                {nombreMesCorto(v.mes)}
                {v.mes === 1 ? ` ${v.anio}` : ""}
              </span>
            ) : null
          )}
        </div>
        <div className="fk-grafico-leyenda">
          <span>
            <i style={{ background: COLOR_SEMAFORO.verde }} /> En meta
          </span>
          <span>
            <i style={{ background: COLOR_SEMAFORO.amarillo }} /> En riesgo
          </span>
          <span>
            <i style={{ background: COLOR_SEMAFORO.rojo }} /> Crítico
          </span>
          <span>
            <i style={{ background: "#174b82", borderRadius: 0, height: 2, marginTop: 4 }} /> Meta
          </span>
        </div>
      </div>

      {/* El SVG arriba da la forma de la tendencia; esta tabla deja el dato exacto de
          cada mes, incluso en series largas donde las barras no llevan etiqueta. */}
      <div className="fk-grafico-tabla-wrap">
        <table className="fk-grafico-tabla">
          <thead>
            <tr>
              <th></th>
              {conDatos.map((v) => (
                <th key={`${v.anio}-${v.mes}`}>
                  {nombreMesCorto(v.mes)}
                  {v.mes === 1 ? ` ${v.anio}` : ""}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Real</td>
              {conDatos.map((v) => (
                <td key={`real-${v.anio}-${v.mes}`}>{formatoIndicador(v.real, unidad)}</td>
              ))}
            </tr>
            <tr>
              <td>Meta</td>
              {conDatos.map((v) => (
                <td key={`meta-${v.anio}-${v.mes}`}>{formatoIndicador(v.meta, unidad)}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
