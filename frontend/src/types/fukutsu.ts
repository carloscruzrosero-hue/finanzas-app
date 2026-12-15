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
