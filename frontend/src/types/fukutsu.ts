// Catálogo fijo de áreas de Fukutsu (espejo de backend/src/utils/constants.ts#AREAS) —
// define la navegación por pestañas, no es editable desde la UI.
export const AREAS = [
  "COBRANZAS_GESTION",
  "COBRANZAS_OPERACIONES",
  "OPERACIONES_MASIVOS",
  "OPERACIONES_CORPORATIVO",
  "CALIDAD",
  "OPERACIONES_EXPERIENCIA",
] as const;
export type Area = (typeof AREAS)[number];

export const AREAS_LABEL: Record<Area, string> = {
  COBRANZAS_GESTION: "Cobranzas - Gestión",
  COBRANZAS_OPERACIONES: "Cobranzas - Operaciones",
  OPERACIONES_MASIVOS: "Operaciones - Masivos",
  OPERACIONES_CORPORATIVO: "Operaciones - Corporativo",
  CALIDAD: "Calidad",
  OPERACIONES_EXPERIENCIA: "Experiencia de Operaciones",
};

export const ROLES_USUARIO_LABEL: Record<string, string> = {
  SUPERADMIN: "Superadmin",
  ADMIN: "Admin",
  EDITOR: "Editor de área",
  LECTOR: "Lector",
};

export interface UsuarioAdmin {
  id: number;
  nombre: string;
  email: string;
  rol: "SUPERADMIN" | "ADMIN" | "EDITOR" | "LECTOR";
  activo: boolean;
  debeCambiarPassword: boolean;
  createdAt: string;
  accesos: { app: "BONDIA" | "FUKUTSU" }[];
  areasRoles: { area: Area }[];
}

export type DireccionIndicador = "MAS_ALTO_MEJOR" | "MAS_BAJO_MEJOR";

export interface Indicator {
  id: number;
  nombre: string;
  areas: Area[];
  unidad: string;
  direccion: DireccionIndicador;
  metaDefecto: number | null;
  umbralVerde: number;
  umbralAmarillo: number;
  orden: number;
  activo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IndicatorValue {
  id: number;
  indicatorId: number;
  anio: number;
  mes: number;
  real: number | null;
  meta: number | null;
  actualizadoPorId: number | null;
  updatedAt: string;
}

export const ESTADOS_ACCION = ["ABIERTA", "EN_CURSO", "BLOQUEADA", "CERRADA"] as const;
export type EstadoAccion = (typeof ESTADOS_ACCION)[number];
export const ESTADOS_ACCION_ABIERTOS: readonly EstadoAccion[] = ["ABIERTA", "EN_CURSO", "BLOQUEADA"];

export const ESTADOS_ACCION_LABEL: Record<EstadoAccion, string> = {
  ABIERTA: "Abierta",
  EN_CURSO: "En curso",
  BLOQUEADA: "Bloqueada",
  CERRADA: "Cerrada",
};

export interface ActionComment {
  id: number;
  actionId: number;
  autorUserId: number | null;
  autorNombre: string;
  comentario: string;
  fecha: string;
}

// De quién depende una acción: persona + área (texto libre, puede ser un área fuera de
// Fukutsu). Una acción creada antes de este formato puede traer área vacía con el texto
// original en persona (ver parsearDependencias en acciones.routes.ts).
export interface DependenciaAccion {
  persona: string;
  area: string;
}

export function textoDependencia(d: DependenciaAccion): string {
  return d.area ? `${d.persona} (${d.area})` : d.persona;
}

export interface UsuarioResponsable {
  id: number;
  nombre: string;
}

export interface ActionSubtask {
  id: number;
  actionId: number;
  titulo: string;
  completada: boolean;
  fecha: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Action {
  id: number;
  titulo: string;
  descripcion: string | null;
  area: Area;
  indicatorId: number | null;
  responsable: string;
  fechaCreacion: string;
  fechaCompromiso: string | null;
  estado: EstadoAccion;
  pctAvance: number;
  dependencias: DependenciaAccion[];
  createdAt: string;
  updatedAt: string;
  comentarios: ActionComment[];
  subtareas: ActionSubtask[];
  vencida: boolean;
}

export const ESTADOS_PROYECTO = ["EN_PLAN", "EN_CURSO", "EN_RIESGO", "ATRASADO", "CERRADO"] as const;
export type EstadoProyecto = (typeof ESTADOS_PROYECTO)[number];
export const ESTADOS_PROYECTO_EN_RIESGO: readonly EstadoProyecto[] = ["EN_RIESGO", "ATRASADO"];

export const ESTADOS_PROYECTO_LABEL: Record<EstadoProyecto, string> = {
  EN_PLAN: "En plan",
  EN_CURSO: "En curso",
  EN_RIESGO: "En riesgo",
  ATRASADO: "Atrasado",
  CERRADO: "Cerrado",
};

export const ESTADOS_HITO = ["PENDIENTE", "EN_CURSO", "COMPLETADO"] as const;
export type EstadoHito = (typeof ESTADOS_HITO)[number];

export const ESTADOS_HITO_LABEL: Record<EstadoHito, string> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  COMPLETADO: "Completado",
};

export interface ProjectMilestone {
  id: number;
  projectId: number;
  nombre: string;
  fecha: string;
  estado: EstadoHito;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectLog {
  id: number;
  projectId: number;
  autorUserId: number | null;
  autorNombre: string;
  avance: string;
  riesgos: string | null;
  proximosPasos: string | null;
  fecha: string;
}

export interface Project {
  id: number;
  nombre: string;
  objetivo: string | null;
  ownerId: number;
  owner: { id: number; nombre: string };
  areas: Area[];
  fechaInicio: string;
  fechaFin: string | null;
  estado: EstadoProyecto;
  pctAvance: number;
  createdAt: string;
  updatedAt: string;
  hitos: ProjectMilestone[];
  bitacora: ProjectLog[];
}

export interface RegistroAuditoria {
  id: number;
  actorUserId: number | null;
  actorNombre: string;
  accion: string;
  entidad: string;
  entidadId: number | null;
  valorAnterior: Record<string, unknown> | null;
  valorNuevo: Record<string, unknown> | null;
  fecha: string;
}
