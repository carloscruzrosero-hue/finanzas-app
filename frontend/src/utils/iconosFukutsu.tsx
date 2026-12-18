import type { ComponentType } from "react";
import {
  IconoCalidad,
  IconoCorporativo,
  IconoCosto,
  IconoExperiencia,
  IconoGestionCobranzas,
  IconoIndicadoresKPI,
  IconoPolizas,
  IconoProcesos,
  IconoRiesgos,
  IconoSiniestros,
  IconoSLA,
} from "../components/IconosFukutsu";
import type { IconProps } from "../components/IconosFukutsu";
import type { Area } from "../types/fukutsu";

type Icono = ComponentType<IconProps>;

export const ICONO_AREA: Record<Area, Icono> = {
  COBRANZAS_GESTION: IconoGestionCobranzas,
  COBRANZAS_OPERACIONES: IconoProcesos,
  OPERACIONES_MASIVOS: IconoPolizas,
  OPERACIONES_CORPORATIVO: IconoCorporativo,
  CALIDAD: IconoCalidad,
  OPERACIONES_EXPERIENCIA: IconoExperiencia,
};

// Sin un campo de ícono en el catálogo (ver plan), se infiere por palabras clave del
// nombre del indicador — orden importa: la primera coincidencia gana.
export function iconoParaIndicador(nombre: string, unidad: string): Icono {
  const n = nombre.toLowerCase();
  if (n.includes("sla")) return IconoSLA;
  if (n.includes("siniestro")) return IconoSiniestros;
  if (n.includes("cartera") || n.includes("mora") || n.includes("error") || n.includes("riesgo")) return IconoRiesgos;
  if (n.includes("costo") || unidad === "USD") return IconoCosto;
  if (n.includes("nps") || n.includes("ces") || n.includes("cliente") || n.includes("servicio")) return IconoExperiencia;
  return IconoIndicadoresKPI;
}
