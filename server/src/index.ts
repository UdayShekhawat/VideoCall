import express from "express";
import type { Request, Response } from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";

import config from "./config.js";
import registerSocketHandlers from "./socket/index.js";
import { initWorkers } from "./mediasoup/index.js";
import type { HealthCheckResponse } from "./types/index.js";

const bootstrap = async (): Promise<void> => {
  // --------------- Mediasoup Workers ---------------
  await initWorkers();

  const app = express();
  const httpServer = createServer(app);

  // --------------- Middleware ---------------
  app.use(cors(config.cors));
  app.use(express.json());

  // --------------- Routes ---------------
  app.get("/health", (_req: Request, res: Response) => {
    const response: HealthCheckResponse = { status: "ok" };
    res.status(200).json(response);
  });

  // --------------- Socket.IO ---------------
  const io = new Server(httpServer, {
    cors: config.cors,
  });

  registerSocketHandlers(io);

  // --------------- Start Server ---------------
  httpServer.listen(config.port, (): void => {
    console.log(`[Server] Listening on http://localhost:${config.port}`);
  });
};

bootstrap().catch((error: unknown) => {
  console.error("[Server] Failed to start:", error);
  process.exit(1);
});
