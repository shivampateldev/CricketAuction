import { PrismaClient } from "@prisma/client";

// Single pooled Prisma client for the process (Phase 1 §7's connection-pooling requirement).
export const prisma = new PrismaClient();
