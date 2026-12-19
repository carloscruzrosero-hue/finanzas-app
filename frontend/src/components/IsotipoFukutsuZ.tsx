import { useId } from "react";

// Isotipo corporativo FukutsuZ (ver FukutsuZ_Manual_Corporativo_Quantum_v2.pdf, pág.
// 3-4 y 13: la Z geométrica "en capas", partida en dos tonos de azul para el efecto
// facetado del manual v2.0 — sin degradados ni sombras (el manual pide evitarlos),
// solo dos bloques de color plano sobre la misma geometría. Sobre fondo claro (p. ej.
// la tarjeta de login, que se mantiene clara) el manual simplifica a un solo tono.
interface IsotipoFukutsuZProps {
  size?: number;
  tono?: "cyan-sobre-navy" | "navy-sobre-claro";
}

const Z_PATH = "M6 5.5h12l-10 13h11";

export function IsotipoFukutsuZ({ size = 28, tono = "cyan-sobre-navy" }: IsotipoFukutsuZProps) {
  const id = useId();
  const placaBg = tono === "cyan-sobre-navy" ? "var(--fk-blue)" : "var(--fk-bg)";

  return (
    <span className="fk-isotipo" style={{ width: size, height: size, background: placaBg }} aria-hidden="true">
      <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
        {tono === "navy-sobre-claro" ? (
          <path d={Z_PATH} stroke="var(--fk-navy)" strokeWidth={3.2} strokeLinecap="square" strokeLinejoin="miter" />
        ) : (
          <>
            <defs>
              <clipPath id={`${id}-sup`}>
                <rect x="0" y="0" width="24" height="12" />
              </clipPath>
              <clipPath id={`${id}-inf`}>
                <rect x="0" y="12" width="24" height="12" />
              </clipPath>
            </defs>
            <path
              d={Z_PATH}
              stroke="var(--fk-accion)"
              strokeWidth={3.2}
              strokeLinecap="square"
              strokeLinejoin="miter"
              clipPath={`url(#${id}-sup)`}
            />
            <path
              d={Z_PATH}
              stroke="var(--fk-cyan)"
              strokeWidth={3.2}
              strokeLinecap="square"
              strokeLinejoin="miter"
              clipPath={`url(#${id}-inf)`}
            />
          </>
        )}
      </svg>
    </span>
  );
}
