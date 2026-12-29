import type { DireccionIndicador, IndicatorValue } from "../types/fukutsu";

export type Semaforo = "verde" | "amarillo" | "rojo" | "gris";

// Tope de visualización para evitar que un real=0 en un indicador "más bajo es mejor"
// (ej. 0 quejas) produzca un % de avance infinito o absurdamente grande.
const TOPE_PCT = 999;

// % de avance = Real / Meta; invertido (Meta / Real) cuando "más bajo es mejor", para que
// superar la meta hacia abajo siga dando un % >= 100 (ver sección 5 del prompt).
export function calcularPctAvance(real: number | null, meta: number | null, direccion: DireccionIndicador): number | null {
  if (real === null || meta === null) return null;
  if (direccion === "MAS_ALTO_MEJOR") {
    if (meta === 0) return real === 0 ? 100 : null;
    return Math.min((real / meta) * 100, TOPE_PCT);
  }
  if (real === 0) return meta === 0 ? 100 : TOPE_PCT;
  return Math.min((meta / real) * 100, TOPE_PCT);
}

// Semáforo: verde >= umbralVerde, amarillo entre umbralAmarillo y umbralVerde, rojo debajo.
export function calcularSemaforo(pctAvance: number | null, umbralVerde: number, umbralAmarillo: number): Semaforo {
  if (pctAvance === null) return "gris";
  if (pctAvance >= umbralVerde) return "verde";
  if (pctAvance >= umbralAmarillo) return "amarillo";
  return "rojo";
}

export const SEMAFORO_LABEL: Record<Semaforo, string> = {
  verde: "En meta",
  amarillo: "En riesgo",
  rojo: "Crítico",
  gris: "Sin datos",
};

export interface Variacion {
  diferencia: number;
  pctCambio: number | null;
}

// Variación del valor Real contra el mes anterior (en unidades del indicador, más el %
// de cambio cuando el valor anterior no es cero).
export function calcularVariacion(actual: number | null, anterior: number | null): Variacion | null {
  if (actual === null || anterior === null) return null;
  const diferencia = actual - anterior;
  const pctCambio = anterior !== 0 ? (diferencia / Math.abs(anterior)) * 100 : null;
  return { diferencia, pctCambio };
}

// Mes calendario anterior al dado, cruzando de año en enero — compartido entre AreaPage
// y el Dashboard general para no duplicar la misma resta en los dos archivos.
export function mesAnterior(anio: number, mes: number): { anio: number; mes: number } {
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 };
}

// Promedio de los meses del año en curso que ya tienen dato Real — funciona tanto para
// indicadores de tasa/porcentaje como de conteo; no es una suma porque mezclar unidades
// (%, USD, #, horas) bajo una sola regla de acumulado no tiene una única respuesta
// correcta sin más contexto del catálogo (se puede ajustar por indicador más adelante).
export function calcularPromedioYTD(valores: IndicatorValue[], indicatorId: number, anio: number): number | null {
  const delAnio = valores.filter((v) => v.indicatorId === indicatorId && v.anio === anio && v.real !== null);
  if (delAnio.length === 0) return null;
  const suma = delAnio.reduce((acc, v) => acc + (v.real as number), 0);
  return suma / delAnio.length;
}

export function valorDelMes(valores: IndicatorValue[], indicatorId: number, anio: number, mes: number): IndicatorValue | undefined {
  return valores.find((v) => v.indicatorId === indicatorId && v.anio === anio && v.mes === mes);
}

// El mes calendario actual casi nunca tiene dato todavía (se carga a cierre de mes) —
// para el tablero mostramos el último mes que sí tiene Real cargado, no el mes en curso,
// para no mostrar "Sin datos" junto a una tendencia que claramente sí tiene historial.
export function ultimoValorConDatos(valores: IndicatorValue[], indicatorId: number): IndicatorValue | undefined {
  return valores
    .filter((v) => v.indicatorId === indicatorId && v.real !== null && v.real !== undefined)
    .sort((a, b) => (b.anio - a.anio) || (b.mes - a.mes))[0];
}

// Variación del Real contra el mismo mes del año anterior — para el "resumen gerencial"
// del área, que compara contra el mismo período del año pasado, no solo el mes previo.
export function calcularVariacionInteranual(valores: IndicatorValue[], indicatorId: number, anio: number, mes: number): Variacion | null {
  const actual = valorDelMes(valores, indicatorId, anio, mes);
  const anterior = valorDelMes(valores, indicatorId, anio - 1, mes);
  return calcularVariacion(actual?.real ?? null, anterior?.real ?? null);
}

// El backend solo devuelve filas que existen (un mes sin dato no tiene fila) — para
// graficar la tendencia hay que completar los meses faltantes con null, si no, los pocos
// meses con dato quedan repartidos a lo ancho de todo el eje como si fueran consecutivos,
// en vez de respetar su posición cronológica real desde enero 2025.
export function serieMensualCompleta(
  valores: IndicatorValue[],
  indicatorId: number,
  anioInicio: number,
  mesInicio: number,
  anioFin: number,
  mesFin: number
): IndicatorValue[] {
  const serie: IndicatorValue[] = [];
  let anio = anioInicio;
  let mes = mesInicio;
  while (anio < anioFin || (anio === anioFin && mes <= mesFin)) {
    const existente = valorDelMes(valores, indicatorId, anio, mes);
    serie.push(existente ?? { id: 0, indicatorId, anio, mes, real: null, meta: null, actualizadoPorId: null, updatedAt: "" });
    mes++;
    if (mes > 12) {
      mes = 1;
      anio++;
    }
  }
  return serie;
}

const NOMBRES_MES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export function nombreMesCorto(mes: number): string {
  return NOMBRES_MES[mes - 1] ?? String(mes);
}

export function formatoIndicador(valor: number | null, unidad: string): string {
  if (valor === null) return "—";
  const texto = Number.isInteger(valor) ? String(valor) : valor.toFixed(1);
  return unidad === "%" ? `${texto}%` : `${texto} ${unidad}`;
}

// Promedio del año hasta el mes de corte (enero..mesCorte), solo meses con Real. Es el
// "Prom. YTD" con corte al mes elegido en el filtro, no al último dato cargado.
export function calcularPromedioYTDAlCorte(valores: IndicatorValue[], indicatorId: number, anio: number, mesCorte: number): number | null {
  const delAnio = valores.filter((v) => v.indicatorId === indicatorId && v.anio === anio && v.mes <= mesCorte && v.real !== null);
  if (delAnio.length === 0) return null;
  return delAnio.reduce((acc, v) => acc + (v.real as number), 0) / delAnio.length;
}

// Meta equivalente del YTD: promedio de las metas de los mismos meses que entran al
// promedio Real (si un mes no tiene meta cargada, usa la meta por defecto del indicador).
export function calcularMetaYTDAlCorte(
  valores: IndicatorValue[],
  indicatorId: number,
  anio: number,
  mesCorte: number,
  metaDefecto: number | null
): number | null {
  const metas = valores
    .filter((v) => v.indicatorId === indicatorId && v.anio === anio && v.mes <= mesCorte && v.real !== null)
    .map((v) => v.meta ?? metaDefecto)
    .filter((m): m is number => m !== null);
  if (metas.length === 0) return metaDefecto;
  return metas.reduce((a, b) => a + b, 0) / metas.length;
}

// Serie del promedio acumulado del año (se reinicia cada enero): en cada mes, el
// promedio del Real de enero a ese mes, y lo mismo para la meta. Sirve para ver si el
// YTD viene subiendo o bajando con cada nuevo resultado.
export function seriePromedioAcumulado(serie: IndicatorValue[], metaDefecto: number | null): IndicatorValue[] {
  let anioActual = -1;
  let sumaReal = 0;
  let nReal = 0;
  let sumaMeta = 0;
  let nMeta = 0;
  return serie.map((v) => {
    if (v.anio !== anioActual) {
      anioActual = v.anio;
      sumaReal = nReal = sumaMeta = nMeta = 0;
    }
    if (v.real !== null) {
      sumaReal += v.real;
      nReal++;
      const meta = v.meta ?? metaDefecto;
      if (meta !== null) {
        sumaMeta += meta;
        nMeta++;
      }
    }
    return {
      ...v,
      real: v.real !== null && nReal > 0 ? sumaReal / nReal : null,
      meta: v.real !== null && nMeta > 0 ? sumaMeta / nMeta : null,
    };
  });
}
