// Iconografía corporativa (ver FukutsuZ_Manual_Corporativo.pdf, pág. 8): lineales,
// geométricos, retícula 24x24, trazo 2px, extremos redondeados. `size` por defecto 20px
// porque la mayoría de usos de este set son de navegación (ver tabla de tamaños del
// manual: 16 tablas / 20 navegación / 24 acciones / 32 tarjetas).
import type { SVGProps } from "react";

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function base(props: IconProps) {
  const { size = 20, ...rest } = props;
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    ...rest,
  };
}

export function IconoDashboard(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function IconoIndicadoresKPI(props: IconProps) {
  return (
    <svg {...base(props)}>
      <line x1="6" y1="18" x2="6" y2="13" />
      <line x1="12" y1="18" x2="12" y2="7" />
      <line x1="18" y1="18" x2="18" y2="10" />
    </svg>
  );
}

export function IconoSLA(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 15a8 8 0 1 1 16 0" />
      <line x1="12" y1="15" x2="15.5" y2="10.5" />
      <circle cx="12" cy="15" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconoRiesgos(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 4 21 19 3 19 Z" />
      <line x1="12" y1="10" x2="12" y2="14" />
      <circle cx="12" cy="16.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconoPolizas(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 3h7l4 4v14H7Z" />
      <path d="M14 3v4h4" />
      <line x1="9.5" y1="12" x2="15" y2="12" />
      <line x1="9.5" y1="15.5" x2="15" y2="15.5" />
    </svg>
  );
}

export function IconoCalidad(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="6" y="4" width="12" height="17" rx="1.5" />
      <path d="M9.5 4V3h5v1" />
      <path d="M9.5 12.5 11 14l3.5-4" />
    </svg>
  );
}

// Cobro/recuperación de cartera: moneda con "$" más una flecha de tendencia ascendente
// (gestión de cobranzas = mejorar el recaudo), distinto del ícono de costo plano de abajo.
export function IconoGestionCobranzas(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="10" cy="14" r="6" />
      <path d="M7.6 12.4c.3-.9 1.2-1.4 2.4-1.4 1.4 0 2.4.7 2.4 1.7s-1 1.5-2.4 1.8c-1.4.3-2.4.8-2.4 1.8s1 1.7 2.4 1.7c1.2 0 2.1-.5 2.4-1.4" />
      <path d="M16.5 4.5h4v4" />
      <path d="M20.5 4.5 15 10" />
    </svg>
  );
}

// Costo/gasto: moneda con "$", sin flecha (indicadores de costo, a diferencia del ícono
// de cobranza de arriba, que sí lleva la flecha de tendencia).
export function IconoCosto(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="8" />
      <path d="M9 14.2c.3.9 1.3 1.5 2.6 1.5 1.6 0 2.6-.8 2.6-1.9 0-1.1-1-1.7-2.6-2-1.6-.3-2.6-.9-2.6-2 0-1.1 1-1.9 2.6-1.9 1.3 0 2.3.6 2.6 1.5" />
      <line x1="12" y1="7.3" x2="12" y2="8.3" />
      <line x1="12" y1="15.7" x2="12" y2="16.7" />
    </svg>
  );
}

// Cuentas corporativas: maletín (cuerpo + asa + línea de apertura), distinto del
// documento de pólizas y del escudo de siniestros.
export function IconoCorporativo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="9" width="16" height="10.5" rx="1.5" />
      <path d="M9 9V6.5C9 5.7 9.7 5 10.5 5h3c.8 0 1.5.7 1.5 1.5V9" />
      <line x1="4" y1="13.8" x2="20" y2="13.8" />
    </svg>
  );
}

// Experiencia del cliente: burbuja de conversación con tail + corazón pequeño dentro
// (satisfacción/feedback), usado tanto para el área como para indicadores de NPS/CES.
export function IconoExperiencia(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4 4v-4H6.5A2.5 2.5 0 0 1 4 13.5Z" />
      <path d="M12 12.1c-1.4-1.3-3-.1-3 1 0 1.3 1.7 2.3 3 3.2 1.3-.9 3-1.9 3-3.2 0-1.1-1.6-2.3-3-1Z" />
    </svg>
  );
}

export function IconoProcesos(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="5" r="2" />
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="19" r="2" />
      <path d="M12 7v4M12 11 6 17M12 11l6 6" />
    </svg>
  );
}

export function IconoSiniestros(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6Z" />
      <path d="M9 12l2 2 4-4.5" />
    </svg>
  );
}

export function IconoDependencia(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="8" width="7" height="8" rx="3" />
      <rect x="13.5" y="8" width="7" height="8" rx="3" />
      <line x1="10" y1="12" x2="14" y2="12" />
    </svg>
  );
}

// Navegación: Proyectos (bandera — hitos/entregables), Usuarios (persona) y Catálogo
// de indicadores (libro, distinto de IconoPolizas: lomo a la izquierda en vez de
// esquina doblada) — ítems del sidebar que antes no tenían ícono propio.
export function IconoProyectos(props: IconProps) {
  return (
    <svg {...base(props)}>
      <line x1="6" y1="3" x2="6" y2="21" />
      <path d="M6 4.5h11l-2.8 3.5 2.8 3.5H6" />
    </svg>
  );
}

export function IconoUsuarios(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="8" r="3.3" />
      <path d="M5 20c0-3.6 3.1-6.3 7-6.3s7 2.7 7 6.3" />
    </svg>
  );
}

// Barra superior: cerrar sesión (puerta + flecha de salida).
export function IconoCerrarSesion(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M10 4H6.5A1.5 1.5 0 0 0 5 5.5v13A1.5 1.5 0 0 0 6.5 20H10" />
      <line x1="20" y1="12" x2="10.5" y2="12" />
      <path d="M16.5 8 20 12l-3.5 4" />
    </svg>
  );
}

export function IconoCatalogo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
      <line x1="4.5" y1="18.5" x2="18" y2="18.5" />
      <line x1="8" y1="8" x2="14" y2="8" />
      <line x1="8" y1="11.5" x2="14" y2="11.5" />
    </svg>
  );
}

// Auditoría: documento con lupa (revisión de registros).
export function IconoAuditoria(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4" />
      <path d="M14 3v4h4" />
      <path d="M18 7v3" />
      <line x1="8" y1="9" x2="11" y2="9" />
      <line x1="8" y1="13" x2="11" y2="13" />
      <circle cx="16" cy="16" r="3" />
      <line x1="18.2" y1="18.2" x2="21" y2="21" />
    </svg>
  );
}

export function IconoParametros(props: IconProps) {
  return (
    <svg {...base(props)}>
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
      <circle cx="9" cy="6" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="7" cy="18" r="2" />
    </svg>
  );
}

export function IconoRiesgo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3l9 16H3z" />
      <line x1="12" y1="10" x2="12" y2="14" />
      <circle cx="12" cy="17" r="0.6" />
    </svg>
  );
}
