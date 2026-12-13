import { Server as HttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import Redis from "ioredis";
import { env } from "../config/env";
import { logger } from "../logger/logger";
import { socketAuthMiddleware } from "./socketAuth";
import { registerBiddingEvents } from "./bidding.events";
import { registerMatchEvents } from "./match.events";

let io: SocketIOServer | undefined;

// Socket.IO bootstrap with the Redis adapter (Phase 1 §2.6/§2.8): without this,
// a broadcast from one server instance would never reach clients connected to
// another instance once the backend is horizontally scaled.
export const initSocketServer = async (httpServer: HttpServer): Promise<SocketIOServer> => {
  io = new SocketIOServer(httpServer, {
    cors: { origin: env.corsAllowedOrigins, credentials: true },
  });

  const pubClient = new Redis(env.REDIS_URL);
  const subClient = pubClient.duplicate();
  pubClient.on("error", (err) => logger.error({ err }, "Redis pub client error"));
  subClient.on("error", (err) => logger.error({ err }, "Redis sub client error"));
  io.adapter(createAdapter(pubClient, subClient));

  io.use(socketAuthMiddleware);
  io.on("connection", (socket) => {
    logger.debug({ socketId: socket.id, userId: socket.data.user?.id }, "Socket connected");
    registerBiddingEvents(socket);
    registerMatchEvents(socket);
  });

  logger.info("Socket.IO server initialized with Redis adapter");
  return io;
};

export const getIO = (): SocketIOServer => {
  if (!io) {
    throw new Error("Socket.IO server has not been initialized yet");
  }
  return io;
};

export const auctionRoom = (auctionId: string): string => `auction:${auctionId}`;

export const matchRoom = (matchId: string): string => `match:${matchId}`;
