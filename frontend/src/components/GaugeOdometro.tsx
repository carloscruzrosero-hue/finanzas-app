import type { Semaforo } from "../utils/indicadores";

// Medidor semicircular tipo velocímetro ("odómetro") para los KPIs del Dashboard
// general. Escala fija del dial: 0-120% de avance a la meta (120 como tope visual —
// igual que un velocímetro físico se queda pegado al máximo cuando el valor real lo
// supera; el valorTexto sigue mostrando el número real, sin recortar).
const ESCALA_MAX = 120;

const COLOR_SEMAFORO: Record<Semaforo, string> = {
  verde: "var(--fk-exito)",
  amarillo: "var(--fk-atencion)",
  rojo: "var(--fk-critico)",
  gris: "var(--fk-pendiente)",
};

const RADIO = 50;
const CENTRO_X = 60;
const CENTRO_Y = 60;
const LARGO_ARCO = Math.PI * RADIO; // longitud de un semicírculo de radio RADIO
const ARCO_PATH = `M ${CENTRO_X - RADIO} ${CENTRO_Y} A ${RADIO} ${RADIO} 0 1 1 ${CENTRO_X + RADIO} ${CENTRO_Y}`;

interface GaugeOdometroProps {
  pct: number | null;
  semaforo: Semaforo;
  valorTexto: string;
  etiqueta?: string;
  size?: number;
}

export function GaugeOdometro({ pct, semaforo, valorTexto, etiqueta, size = 112 }: GaugeOdometroProps) {
  const clamped = Math.max(0, Math.min(pct ?? 0, ESCALA_MAX));
  const largoValor = (clamped / ESCALA_MAX) * LARGO_ARCO;
  const colorValor = pct === null ? COLOR_SEMAFORO.gris : COLOR_SEMAFORO[semaforo];
  const anguloAguja = -90 + (clamped / ESCALA_MAX) * 180;
  const alto = Math.round(size * (66 / 120));

  return (
    <div className="fk-gauge" style={{ width: size }}>
      <svg width={size} height={alto} viewBox="0 0 120 66">
        <path d={ARCO_PATH} fill="none" stroke="var(--fk-gray)" strokeWidth={9} strokeLinecap="round" />
        <path
          d={ARCO_PATH}
          fill="none"
          strokeWidth={9}
          strokeLinecap="round"
          style={{ stroke: colorValor }}
          strokeDasharray={`${largoValor} ${LARGO_ARCO}`}
        />
        <line
          x1={CENTRO_X}
          y1={CENTRO_Y}
          x2={CENTRO_X}
          y2={CENTRO_Y - RADIO + 8}
          strokeWidth={2.5}
          strokeLinecap="round"
          style={{ stroke: pct === null ? COLOR_SEMAFORO.gris : "var(--fk-navy)" }}
          transform={`rotate(${anguloAguja} ${CENTRO_X} ${CENTRO_Y})`}
        />
        <circle cx={CENTRO_X} cy={CENTRO_Y} r={4} style={{ fill: pct === null ? COLOR_SEMAFORO.gris : "var(--fk-navy)" }} />
      </svg>
      <p className="fk-gauge-valor">{valorTexto}</p>
      {etiqueta && <p className="fk-gauge-etiqueta">{etiqueta}</p>}
    </div>
  );
}
