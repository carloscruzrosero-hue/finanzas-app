// Isotipo corporativo FukutsuZ (ver FukutsuZ_Manual_Corporativo.pdf, pág. 3-4: "Sistema
// de logotipo" / "Isotipo y normas de uso"). Es la versión plana de la Z geométrica —no
// la variante circular con degradado de la pág. 13, que el propio manual señala como
// referencia conceptual, no como versión recomendada para producción.
interface IsotipoFukutsuZProps {
  size?: number;
  tono?: "cyan-sobre-navy" | "navy-sobre-claro";
}

const PLACA_BG: Record<NonNullable<IsotipoFukutsuZProps["tono"]>, string> = {
  "cyan-sobre-navy": "var(--fk-blue)",
  "navy-sobre-claro": "var(--fk-bg)",
};

const Z_COLOR: Record<NonNullable<IsotipoFukutsuZProps["tono"]>, string> = {
  "cyan-sobre-navy": "var(--fk-cyan)",
  "navy-sobre-claro": "var(--fk-navy)",
};

export function IsotipoFukutsuZ({ size = 28, tono = "cyan-sobre-navy" }: IsotipoFukutsuZProps) {
  return (
    <span
      className="fk-isotipo"
      style={{ width: size, height: size, background: PLACA_BG[tono] }}
      aria-hidden="true"
    >
      <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
        <path
          d="M6 5.5h12l-10 13h11"
          stroke={Z_COLOR[tono]}
          strokeWidth={3.2}
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
      </svg>
    </span>
  );
}
