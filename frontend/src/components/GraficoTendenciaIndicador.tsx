import { useId, useState } from "react";
import type { Area, DireccionIndicador, IndicatorValue } from "../types/fukutsu";
import { AREAS_LABEL } from "../types/fukutsu";
import { ICONO_AREA } from "../utils/iconosFukutsu";
import { calcularPctAvance, calcularSemaforo, formatoIndicador, nombreMesCorto } from "../utils/indicadores";
import type { Semaforo } from "../utils/indicadores";

interface Props {
  valores: IndicatorValue[];
  unidad: string;
  direccion: DireccionIndicador;
  metaDefecto: number | null;
  umbralVerde: number;
  umbralAmarillo: number;
  areas: Area[];
}

// Mismos colores que el semáforo del resto de la app (.fk-semaforo-*) — el estado de
// cumplimiento es un color de "status", reservado, no una paleta categórica nueva.
const COLOR_SEMAFORO: Record<Semaforo, string> = {
  verde: "var(--fk-exito)",
  amarillo: "var(--fk-atencion)",
  rojo: "var(--fk-critico)",
  gris: "var(--fk-pendiente)",
};

// Formato ejecutivo: arriba la variación interanual (mismo mes, año anterior) como
// lollipop; abajo el Real del mes como línea coloreada por estado de cumplimiento (no por
// el valor en sí — el color es "semáforo", igual que el resto del tablero), con la Meta
// como línea de referencia punteada. Ya no se "montan" números sobre el gráfico (ver
// CLAUDE.md del proyecto / pedido del usuario): el dato exacto solo aparece en el tooltip
// al pasar el mouse (y en la tabla de abajo, siempre visible).
export function GraficoTendenciaIndicador({ valores, unidad, direccion, metaDefecto, umbralVerde, umbralAmarillo, areas }: Props) {
  const idGradiente = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const conDatos = valores.filter((v) => v.real !== null || v.meta !== null);
  if (conDatos.length === 0) return <p className="text-muted">Sin datos para graficar todavía.</p>;

  const n = valores.length;
  const ANCHO = 100;
  const anchoPaso = ANCHO / n;
  const xCentro = (i: number) => anchoPaso * i + anchoPaso / 2;

  // --- Panel de línea (Real por mes, punto coloreado por semáforo; Meta = línea punteada) ---
  const ALTO_BARRAS = 80;
  const MARGEN_INF = 12;
  const MARGEN_SUP = 8;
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

  const indicesConReal = valores.map((v, i) => (v.real !== null ? i : null)).filter((i): i is number => i !== null);
  const puntosReal = indicesConReal.map((i) => `${xCentro(i)},${escalaY(valores[i].real as number)}`).join(" ");
  const areaRelleno =
    indicesConReal.length > 0
      ? `${xCentro(indicesConReal[0])},${baseY} ${puntosReal} ${xCentro(indicesConReal[indicesConReal.length - 1])},${baseY}`
      : "";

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

  const ALTO_VAR = 34;
  const baseYVar = ALTO_VAR / 2;
  const maxAbsPct = Math.max(10, ...variaciones.map((v) => Math.abs(v.pctCambio)));
  const escalaYVar = (pct: number) => baseYVar - (pct / maxAbsPct) * (baseYVar - 6);

  const hoverValor = hoverIdx !== null ? valores[hoverIdx] : null;
  const hoverVariacion = hoverIdx !== null ? variaciones.find((v) => v.i === hoverIdx) ?? null : null;

  return (
    <div className="fk-grafico-ejecutivo" onMouseLeave={() => setHoverIdx(null)}>

      {variaciones.length > 0 && (
        <div className="fk-grafico-var">
          <p className="fk-grafico-var-titulo">Variación interanual (mismo mes, año anterior)</p>
          <div className="fk-grafico-var-cuerpo">
            <svg viewBox={`0 0 ${ANCHO} ${ALTO_VAR}`} preserveAspectRatio="none" className="fk-grafico-var-svg" role="img" aria-label="Variación interanual por mes">
              <line x1={0} y1={baseYVar} x2={ANCHO} y2={baseYVar} stroke="var(--fk-gray)" strokeWidth={0.4} />
              {hoverIdx !== null && <line x1={xCentro(hoverIdx)} y1={0} x2={xCentro(hoverIdx)} y2={ALTO_VAR} stroke="var(--fk-cyan)" strokeWidth={0.4} strokeDasharray="1.5,1.5" />}
              {variaciones.map(({ i, pctCambio, mejora }) => {
                const x = xCentro(i);
                const y = escalaYVar(pctCambio);
                const color = mejora ? "var(--fk-exito)" : "var(--fk-critico)";
                const activo = hoverIdx === i;
                return (
                  <g key={i} onMouseEnter={() => setHoverIdx(i)} style={{ cursor: "pointer" }}>
                    <line x1={x} y1={baseYVar} x2={x} y2={y} stroke={color} strokeWidth={activo ? 1.1 : 0.8} />
                    <circle cx={x} cy={y} r={activo ? 2.2 : 1.6} fill={color} stroke="#fff" strokeWidth={0.4} />
                    <circle cx={x} cy={y} r={3.2} fill="transparent" />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      <div className="grafico-evolutivo">
        {hoverValor && (
          <div className="fk-grafico-tooltip" style={{ left: `${xCentro(hoverIdx!)}%` }}>
            <p className="fk-grafico-tooltip-fecha">
              {nombreMesCorto(hoverValor.mes)} {hoverValor.anio}
            </p>
            <p>
              Real: <strong>{formatoIndicador(hoverValor.real, unidad)}</strong>
            </p>
            <p>Meta: {formatoIndicador(hoverValor.meta ?? metaDefecto, unidad)}</p>
            {hoverVariacion && (
              <p className={hoverVariacion.mejora ? "fk-var-sube" : "fk-var-baja"}>
                {hoverVariacion.pctCambio >= 0 ? "+" : ""}
                {hoverVariacion.pctCambio.toFixed(1)}% vs año anterior
              </p>
            )}
            <div className="fk-grafico-tooltip-areas">
              {areas.map((a) => {
                const IconoArea = ICONO_AREA[a];
                return (
                  <span key={a} title={AREAS_LABEL[a]}>
                    <IconoArea size={14} /> {AREAS_LABEL[a]}
                  </span>
                );
              })}
            </div>
          </div>
        )}
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO_BARRAS}`}
          preserveAspectRatio="none"
          className="grafico-svg"
          role="img"
          aria-label="Real mensual por estado de cumplimiento, con meta de referencia"
        >
          <defs>
            <linearGradient id={idGradiente} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--fk-cyan)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--fk-cyan)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1={0} y1={baseY} x2={ANCHO} y2={baseY} stroke="var(--fk-gray)" strokeWidth={0.3} />
          {hoverIdx !== null && <line x1={xCentro(hoverIdx)} y1={0} x2={xCentro(hoverIdx)} y2={ALTO_BARRAS} stroke="var(--fk-cyan)" strokeWidth={0.4} strokeDasharray="1.5,1.5" />}
          {areaRelleno && <polygon points={areaRelleno} fill={`url(#${idGradiente})`} stroke="none" />}
          <polyline points={puntosMeta} fill="none" stroke="var(--fk-atencion)" strokeWidth={0.9} strokeDasharray="2.4,1.6" />
          <polyline points={puntosReal} fill="none" stroke="var(--fk-cyan)" strokeWidth={1.1} />
          {valores.map((v, i) =>
            v.real !== null ? (
              <g key={`punto-${i}`} onMouseEnter={() => setHoverIdx(i)} style={{ cursor: "pointer" }}>
                <circle
                  cx={xCentro(i)}
                  cy={escalaY(v.real)}
                  r={hoverIdx === i ? 2.6 : 1.9}
                  fill={COLOR_SEMAFORO[semaforoDe(v)]}
                  stroke="#fff"
                  strokeWidth={0.5}
                />
                <circle cx={xCentro(i)} cy={escalaY(v.real)} r={3.6} fill="transparent" />
              </g>
            ) : null
          )}
        </svg>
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
            <i style={{ background: "var(--fk-atencion)", borderRadius: 0, height: 2, marginTop: 4 }} /> Meta
          </span>
        </div>
      </div>

      {/* El SVG arriba da la forma de la tendencia; esta tabla deja el dato exacto de
          cada mes, incluso en series largas donde ya no hay etiquetas sobre el gráfico. */}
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
