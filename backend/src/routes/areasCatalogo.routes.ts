import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { registrarAuditoria } from "../utils/auditoria";
import { requireRole } from "../middleware/auth";

// Paleta de áreas (Parámetros). Cualquier usuario de Fukutsu la lee (la usan las listas
// desplegables de dependencias y riesgos); solo el SUPERADMIN la administra. No hay
// DELETE: un área se desactiva para no romper dependencias o riesgos que ya la usan.
const router = Router();

function claveNombre(texto: string): string {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

router.get("/", async (req, res, next) => {
  try {
    const incluirInactivas = req.query.todas === "1" && req.usuario!.rol === "SUPERADMIN";
    const areas = await prisma.areaCatalogo.findMany({
      where: incluirInactivas ? {} : { activo: true },
      orderBy: { nombre: "asc" },
    });
    res.json(areas);
  } catch (err) {
    next(err);
  }
});

const areaSchema = z.object({ nombre: z.string().trim().min(2).max(60) });

// Rechaza nombres que solo difieren en mayúsculas o tildes ("Tecnologia" vs "Tecnología").
async function nombreDuplicado(nombre: string, exceptoId?: number) {
  const todas = await prisma.areaCatalogo.findMany({ select: { id: true, nombre: true } });
  return todas.some((a) => a.id !== exceptoId && claveNombre(a.nombre) === claveNombre(nombre));
}

router.post("/", requireRole("SUPERADMIN"), async (req, res, next) => {
  try {
    const { nombre } = areaSchema.parse(req.body);
    if (await nombreDuplicado(nombre)) return res.status(409).json({ error: "Ya existe un área con ese nombre." });
    const nueva = await prisma.areaCatalogo.create({ data: { nombre } });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "CREAR",
      entidad: "AreaCatalogo",
      entidadId: nueva.id,
      valorNuevo: { nombre },
    });
    res.status(201).json(nueva);
  } catch (err) {
    next(err);
  }
});

const actualizarSchema = z.object({ nombre: z.string().trim().min(2).max(60).optional(), activo: z.boolean().optional() });

router.put("/:id", requireRole("SUPERADMIN"), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const datos = actualizarSchema.parse(req.body);
    const existente = await prisma.areaCatalogo.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "Área no encontrada." });
    if (datos.nombre && (await nombreDuplicado(datos.nombre, id))) {
      return res.status(409).json({ error: "Ya existe un área con ese nombre." });
    }
    const actualizada = await prisma.areaCatalogo.update({ where: { id }, data: datos });
    await registrarAuditoria({
      actorUserId: req.usuario!.id,
      actorNombre: req.usuario!.nombre,
      accion: "ACTUALIZAR",
      entidad: "AreaCatalogo",
      entidadId: id,
      valorAnterior: { nombre: existente.nombre, activo: existente.activo },
      valorNuevo: { nombre: actualizada.nombre, activo: actualizada.activo },
    });
    res.json(actualizada);
  } catch (err) {
    next(err);
  }
});

export default router;
