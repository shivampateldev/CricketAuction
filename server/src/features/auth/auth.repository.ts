import { prisma } from "../../db/prisma";

export const authRepository = {
  findUserById: (id: string) => prisma.user.findFirst({ where: { id, deletedAt: null } }),

  findByEmail: (email: string) => prisma.user.findFirst({ where: { email, deletedAt: null } }),
};
