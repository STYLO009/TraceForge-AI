import { PrismaClient } from "@prisma/client";

/**
 * Prisma client singleton — survives Next.js hot reload in development.
 * All data access in the web app goes through this client.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
