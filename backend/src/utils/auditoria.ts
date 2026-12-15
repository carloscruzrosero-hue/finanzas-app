import { Prisma } from "@prisma/client";
import { prisma } from "../db";

// valorAnterior/valorNuevo: solo los campos que cambiaron, no el objeto completo (ver
// AuditLog en schema.prisma). No lanza si falla el registro — la acción administrativa ya
// se aplicó; perder la auditoría de un intento no debería revertirla ni romper la request.
export async function registrarAuditoria(params: {
  actorUserId: number;
  actorNombre: string;
  accion: string;
  entidad: string;
  entidadId?: number;
  valorAnterior?: Record<string, unknown>;
  valorNuevo?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: params.actorUserId,
        actorNombre: params.actorNombre,
        accion: params.accion,
        entidad: params.entidad,
        entidadId: params.entidadId,
        valorAnterior: params.valorAnterior as Prisma.InputJsonValue | undefined,
        valorNuevo: params.valorNuevo as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (err) {
    console.error("No se pudo registrar en auditoría:", err);
  }
}
