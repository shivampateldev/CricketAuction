import { createServer } from "http";
import { app } from "./app";
import { initSocketServer } from "./sockets/io";
import { env } from "./config/env";
import { logger } from "./logger/logger";

const httpServer = createServer(app);

const bootstrap = async () => {
  await initSocketServer(httpServer);
  httpServer.listen(env.PORT, () => {
    logger.info(`AuctionZone server listening on port ${env.PORT}`);
  });
};

bootstrap().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
