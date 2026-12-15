import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  console.error(err);

  if (err instanceof ZodError) {
    const mensaje = err.issues.map((i) => i.message).join(" ");
    return res.status(400).json({ error: mensaje || "Datos inválidos." });
  }

  const status = err.status || 500;
  const esProduccion = process.env.NODE_ENV === "production";
  const mensaje = status < 500 || !esProduccion ? err.message || "Error interno del servidor." : "Error interno del servidor.";
  res.status(status).json({ error: mensaje });
}
