// Catálogo fijo de áreas de Fukutsu (espejo de backend/src/utils/constants.ts#AREAS) —
// define la navegación por pestañas, no es editable desde la UI.
export const AREAS = [
  "COBRANZAS_GESTION",
  "COBRANZAS_OPERACIONES",
  "OPERACIONES_MASIVOS",
  "OPERACIONES_CORPORATIVO",
  "CALIDAD",
] as const;
export type Area = (typeof AREAS)[number];

export const AREAS_LABEL: Record<Area, string> = {
  COBRANZAS_GESTION: "Cobranzas - Gestión",
  COBRANZAS_OPERACIONES: "Cobranzas - Operaciones",
  OPERACIONES_MASIVOS: "Operaciones - Masivos",
  OPERACIONES_CORPORATIVO: "Operaciones - Corporativo",
  CALIDAD: "Calidad",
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
  area: Area;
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

export interface Action {
  id: number;
  titulo: string;
  descripcion: string | null;
  area: Area;
  indicatorId: number | null;
  responsable: string;
  fechaCreacion: string;
  fechaCompromiso: string;
  estado: EstadoAccion;
  pctAvance: number;
  createdAt: string;
  updatedAt: string;
  comentarios: ActionComment[];
  vencida: boolean;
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
