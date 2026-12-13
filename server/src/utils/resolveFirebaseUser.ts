import { DecodedIdToken } from "firebase-admin/auth";
import { prisma } from "../db/prisma";
import { env } from "../config/env";
import { AuthenticationError } from "./errors";

export const isAuthorizedAdminEmail = (email?: string | null): boolean => {
  if (!env.ADMIN_EMAIL || !email) return false;
  return email.trim().toLowerCase() === env.ADMIN_EMAIL;
};

export const resolveFirebaseUser = async (decoded: DecodedIdToken) => {
  if (decoded.firebase?.sign_in_provider === "password" && !decoded.email_verified) {
    throw new AuthenticationError("Email not verified");
  }

  const isAdmin = isAuthorizedAdminEmail(decoded.email);

  const existing = await prisma.user.findFirst({
    where: { firebaseUid: decoded.uid, deletedAt: null },
  });
  if (existing) {
    // Enforce single-administrator invariant on every login:
    // only ADMIN_EMAIL may hold the admin role; all others are downgraded.
    if (isAdmin && existing.role !== "admin") {
      return prisma.user.update({
        where: { id: existing.id },
        data: { role: "admin" },
      });
    }
    if (!isAdmin && existing.role === "admin") {
      return prisma.user.update({
        where: { id: existing.id },
        data: { role: "viewer" },
      });
    }
    return existing;
  }

  try {
    return await prisma.user.create({
      data: {
        firebaseUid: decoded.uid,
        email: decoded.email!,
        name: decoded.name ?? decoded.email!.split("@")[0],
        avatarUrl: decoded.picture ?? null,
        role: isAdmin ? "admin" : "viewer",
      },
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      const fallback = await prisma.user.findFirst({
        where: { firebaseUid: decoded.uid, deletedAt: null },
      });
      if (fallback) return fallback;
    }
    throw err;
  }
};
