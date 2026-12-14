import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { logger } from "./logger/logger";
import { errorHandler } from "./middleware/errorHandler";
import { prisma } from "./db/prisma";
import { redis } from "./db/redis";
import { authRouter } from "./features/auth/auth.routes";
import { auctionRouter } from "./features/auction/auction.routes";
import { teamRouter } from "./features/team/team.routes";
import { playerRouter } from "./features/player/player.routes";
import { biddingRouter } from "./features/bidding/bidding.routes";
import { profileRouter } from "./features/profile/profile.routes";
import { tournamentRouter } from "./features/tournament/tournament.routes";
import { matchRouter } from "./features/match/match.routes";

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.corsAllowedOrigins,
    credentials: true,
  }),
);
// Default 100kb limit is far too small for a base64-encoded photo upload
// (Team.leaderPhotoUrl / Player.photoUrl) — raised to fit one compressed
// image comfortably (photo.schema.ts caps the field itself at ~600kb).
app.use(express.json({ limit: "2mb" }));
app.use(pinoHttp({ logger }));

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

app.get("/health/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
    res.status(200).json({ status: "ready" });
  } catch (err) {
    logger.error({ err }, "Readiness check failed");
    res.status(503).json({ status: "not ready" });
  }
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/profiles", profileRouter);
app.use("/api/v1/tournaments", tournamentRouter);
app.use("/api/v1/matches", matchRouter);
app.use("/api/v1/auctions", auctionRouter);
app.use("/api/v1/teams", teamRouter);
app.use("/api/v1/players", playerRouter);
app.use("/api/v1", biddingRouter);

app.use(errorHandler);
