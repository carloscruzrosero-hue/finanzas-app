// Valores permitidos para los campos tipo "enum" del schema (SQLite no soporta enums
// nativos de Prisma, así que se modelan como String y se validan aquí).

export const TIPOS_CUENTA = ["EFECTIVO", "BANCO", "TARJETA_CREDITO"] as const;
export type TipoCuenta = (typeof TIPOS_CUENTA)[number];

export const TIPOS_CATEGORIA = ["GASTO", "INGRESO"] as const;
export type TipoCategoria = (typeof TIPOS_CATEGORIA)[number];

export const ESTADOS_TRANSACCION = ["PENDIENTE", "CONFIRMADA"] as const;
export type EstadoTransaccion = (typeof ESTADOS_TRANSACCION)[number];

export const FRECUENCIAS_ORDEN = ["MENSUAL", "QUINCENAL", "ANUAL"] as const;
export type FrecuenciaOrden = (typeof FRECUENCIAS_ORDEN)[number];

export const ESTADOS_PROGRAMADA = ["PENDIENTE", "EJECUTADA", "CANCELADA"] as const;
export type EstadoProgramada = (typeof ESTADOS_PROGRAMADA)[number];

export const ESTADOS_CIERRE = ["ABIERTO", "CERRADO"] as const;
export type EstadoCierre = (typeof ESTADOS_CIERRE)[number];

export const FRECUENCIAS_DEUDA = ["UNICO", "QUINCENAL", "MENSUAL", "ANUAL"] as const;
export type FrecuenciaDeuda = (typeof FRECUENCIAS_DEUDA)[number];

export const ESTADOS_DEUDA = ["ACTIVA", "PAGADA", "CANCELADA"] as const;
export type EstadoDeuda = (typeof ESTADOS_DEUDA)[number];

export const ESTADOS_CUOTA = ["PENDIENTE", "PAGADA"] as const;
export type EstadoCuota = (typeof ESTADOS_CUOTA)[number];

export const APPS = ["BONDIA", "FUKUTSU"] as const;
export type App = (typeof APPS)[number];

// SUPERADMIN/ADMIN: acceso total (ADMIN no puede tocar al SUPERADMIN, ver
// routes/usuarios.routes.ts). EDITOR: ve todo en Fukutsu, edita solo sus áreas
// asignadas (ver UserAreaRole). LECTOR: solo ve, no edita ningún área.
export const ROLES_USUARIO = ["SUPERADMIN", "ADMIN", "EDITOR", "LECTOR"] as const;
export type RolUsuario = (typeof ROLES_USUARIO)[number];

// Áreas de Fukutsu con pestaña propia (tablero + ingreso de datos + acciones pendientes).
// Catálogo fijo (define la navegación), no editable desde la UI — ver UserAreaRole.
export const AREAS = [
  "COBRANZAS_GESTION",
  "COBRANZAS_OPERACIONES",
  "OPERACIONES_MASIVOS",
  "OPERACIONES_CORPORATIVO",
  "CALIDAD",
  "OPERACIONES_EXPERIENCIA",
] as const;
export type Area = (typeof AREAS)[number];

// Define cómo se calcula el % de avance de un indicador (ver routes/indicadores.routes.ts
// y frontend/src/utils/indicadores.ts): MAS_ALTO_MEJOR = real/meta; MAS_BAJO_MEJOR =
// meta/real (invertido, para que bajar del umbral siga siendo "bueno").
export const DIRECCIONES_INDICADOR = ["MAS_ALTO_MEJOR", "MAS_BAJO_MEJOR"] as const;
export type DireccionIndicador = (typeof DIRECCIONES_INDICADOR)[number];

// "VENCIDA" no es un estado guardado (ver Action.estado en schema.prisma): se calcula al
// leer como un estado abierto (cualquiera de estos tres) con fechaCompromiso ya pasada.
export const ESTADOS_ACCION = ["ABIERTA", "EN_CURSO", "BLOQUEADA", "CERRADA"] as const;
export type EstadoAccion = (typeof ESTADOS_ACCION)[number];
export const ESTADOS_ACCION_ABIERTOS: readonly EstadoAccion[] = ["ABIERTA", "EN_CURSO", "BLOQUEADA"];

export const ESTADOS_PROYECTO = ["EN_PLAN", "EN_CURSO", "EN_RIESGO", "ATRASADO", "CERRADO"] as const;
export type EstadoProyecto = (typeof ESTADOS_PROYECTO)[number];
// Dashboard general (sección 3 del prompt): "proyectos en riesgo" se calcula filtrando por
// estos dos estados, no es un flag propio.
export const ESTADOS_PROYECTO_EN_RIESGO: readonly EstadoProyecto[] = ["EN_RIESGO", "ATRASADO"];

export const TIPOS_RIESGO = ["RIESGO", "AUDITORIA"] as const;
export const ESTADOS_RIESGO = ["ABIERTO", "EN_MITIGACION", "CERRADO"] as const;
export const PROBABILIDADES_RIESGO = ["BAJA", "MEDIA", "ALTA"] as const;
export const IMPACTOS_RIESGO = ["BAJO", "MEDIO", "ALTO"] as const;

export const ESTADOS_HITO = ["PENDIENTE", "EN_CURSO", "COMPLETADO"] as const;
export type EstadoHito = (typeof ESTADOS_HITO)[number];
