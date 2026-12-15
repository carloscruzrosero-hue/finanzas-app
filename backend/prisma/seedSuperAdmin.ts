// Crea (o actualiza) al superadmin inicial con acceso a Bondía y Fukutsu. Es idempotente
// (upsert por email), y nunca corre automático en deploy — se ejecuta manualmente
// (npm run seed:superadmin) después de configurar MASTER_EMAIL/MASTER_INITIAL_PASSWORD
// en el .env real (nunca se escriben en el código).
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.MASTER_EMAIL;
  const passwordInicial = process.env.MASTER_INITIAL_PASSWORD;
  if (!email || !passwordInicial) {
    throw new Error("Faltan MASTER_EMAIL y/o MASTER_INITIAL_PASSWORD en el .env.");
  }

  const passwordHash = await bcrypt.hash(passwordInicial, 10);

  const superadmin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      nombre: "Superadmin",
      email,
      passwordHash,
      rol: "SUPERADMIN",
      debeCambiarPassword: true,
    },
  });

  await prisma.appAccess.upsert({
    where: { userId_app: { userId: superadmin.id, app: "BONDIA" } },
    update: {},
    create: { userId: superadmin.id, app: "BONDIA" },
  });
  await prisma.appAccess.upsert({
    where: { userId_app: { userId: superadmin.id, app: "FUKUTSU" } },
    update: {},
    create: { userId: superadmin.id, app: "FUKUTSU" },
  });

  console.log(`Superadmin listo: ${superadmin.email} (debe cambiar la contraseña en el primer ingreso).`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
