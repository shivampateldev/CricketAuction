import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().min(1, "REDIS_URL is required"),
  FIREBASE_PROJECT_ID: z.string().min(1, "FIREBASE_PROJECT_ID is required"),
  FIREBASE_CLIENT_EMAIL: z.string().email("FIREBASE_CLIENT_EMAIL must be a valid email"),
  FIREBASE_PRIVATE_KEY: z.string().min(1, "FIREBASE_PRIVATE_KEY is required"),
  ADMIN_EMAIL: z
    .string()
    .email("ADMIN_EMAIL must be a valid email")
    .transform((s) => s.trim().toLowerCase())
    .optional(),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:5173"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  // Keep the deployed frontend reachable even when the hosting service has not
  // yet been given CORS_ALLOWED_ORIGINS. Additional environments remain opt-in
  // through the environment variable.
  corsAllowedOrigins: [
    ...new Set([
      ...parsed.data.CORS_ALLOWED_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean),
      "https://ctms-3345.vercel.app",
      "https://cricketauction-git-main-shivampateldevs-projects.vercel.app",
      "https://cricketauction-six.vercel.app",
    ]),
  ],
  isProduction: parsed.data.NODE_ENV === "production",
};
