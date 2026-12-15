import type { IndicatorValue } from "../types/fukutsu";
import { formatoIndicador, nombreMesCorto } from "../utils/indicadores";

// Línea de tendencia mensual (Real vs Meta) para un indicador — mismo enfoque de SVG puro
// sin librería externa que GraficoEvolutivo.tsx (ver ese archivo), adaptado a una sola
// serie "fuerte" (Real) con la Meta como línea de referencia punteada, en vez de dos
// series con igual peso visual (evita competir por atención con el objetivo).
export function GraficoTendenciaIndicador({ valores, unidad }: { valores: IndicatorValue[]; unidad: string }) {
  const conDatos = valores.filter((v) => v.real !== null || v.meta !== null);
  if (conDatos.length === 0) return <p className="text-muted">Sin datos para graficar todavía.</p>;

  const ANCHO = 100;
  const ALTO = 50;
  const MARGEN_INF = 10;
  const MARGEN_SUP = 6;
  const ALTURA_UTIL = ALTO - MARGEN_INF - MARGEN_SUP;
  const baseY = ALTO - MARGEN_INF;

  const todosLosValores = valores.flatMap((v) => [v.real, v.meta]).filter((v): v is number => v !== null);
  const maxValor = Math.max(1, ...todosLosValores);
  const minValor = Math.min(0, ...todosLosValores);
  const rango = maxValor - minValor || 1;
  const escalaY = (valor: number) => baseY - ((valor - minValor) / rango) * ALTURA_UTIL;

  const anchoPaso = valores.length > 1 ? ANCHO / (valores.length - 1) : ANCHO;
  const x = (i: number) => (valores.length > 1 ? i * anchoPaso : ANCHO / 2);

  function puntos(campo: "real" | "meta"): string {
    return valores
      .map((v, i) => (v[campo] !== null ? `${x(i)},${escalaY(v[campo] as number)}` : null))
      .filter((p): p is string => p !== null)
      .join(" ");
  }

  // Con series largas (24+ meses), una etiqueta por mes se amontona e ilegible — se
  // etiquetan solo algunos meses (primero, último y pasos intermedios), nunca todos.
  const MAX_ETIQUETAS = 8;
  const pasoEtiqueta = Math.max(1, Math.ceil(valores.length / MAX_ETIQUETAS));
  const indicesEtiquetados = new Set(valores.map((_, i) => i).filter((i) => i % pasoEtiqueta === 0 || i === valores.length - 1));

  return (
    <div className="grafico-evolutivo">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} preserveAspectRatio="none" className="grafico-svg" role="img" aria-label="Tendencia mensual Real vs Meta">
        <line x1={0} y1={baseY} x2={ANCHO} y2={baseY} stroke="#e2e8f0" strokeWidth={0.3} />

        <polyline points={puntos("meta")} fill="none" stroke="#94a3b8" strokeWidth={0.6} strokeDasharray="2,1.4" />
        <polyline points={puntos("real")} fill="none" stroke="#174b82" strokeWidth={0.8} />

        {valores.map((v, i) =>
          v.real !== null ? (
            <circle key={`real-${v.anio}-${v.mes}`} cx={x(i)} cy={escalaY(v.real)} r={1} fill="#174b82">
              <title>{`${nombreMesCorto(v.mes)} ${v.anio} — Real: ${formatoIndicador(v.real, unidad)}`}</title>
            </circle>
          ) : null
        )}

      </svg>
      {/* Las etiquetas de mes van en HTML, no en el SVG: con preserveAspectRatio="none" el
          eje X se estira de forma distinta al Y, y el texto dentro del viewBox queda
          deformado/ilegible una vez escalado. */}
      <div className="fk-grafico-ejes">
        {valores.map((v, i) =>
          indicesEtiquetados.has(i) ? (
            <span key={`label-${v.anio}-${v.mes}`} style={{ left: `${x(i)}%` }}>
              {nombreMesCorto(v.mes)}
              {v.mes === 1 ? ` ${v.anio}` : ""}
            </span>
          ) : null
        )}
      </div>
      <div className="fk-grafico-leyenda">
        <span>
          <i style={{ background: "#174b82" }} /> Real
        </span>
        <span>
          <i style={{ background: "#94a3b8" }} /> Meta
        </span>
      </div>

      {/* El SVG arriba solo deja ver la forma de la tendencia; sin esta tabla, el dato
          exacto de cada mes solo era visible pasando el mouse punto por punto. */}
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
