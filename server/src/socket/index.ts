import type { Server, Socket } from "socket.io";

import registerRoomHandler, { rooms } from "./roomHandler.js";
import registerTransportHandler from "./transportHandler.js";
import registerProducerHandler from "./producerHandler.js";
import registerConsumerHandler from "./consumerHandler.js";
import registerChatHandler from "./chatHandler.js";

/**
 * Registers all Socket.IO event handlers on the given io instance.
 * Each feature's socket logic is split into dedicated handler files
 * and composed here.
 */
const registerSocketHandlers = (io: Server): void => {
  io.on("connection", (socket: Socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    // Feature handlers
    registerRoomHandler(io, socket);
    registerTransportHandler(socket, rooms);
    registerProducerHandler(socket, rooms);
    registerConsumerHandler(socket, rooms);
    registerChatHandler(socket, rooms);

    socket.on("disconnect", (reason: string) => {
      console.log(`[Socket] Client disconnected: ${socket.id} — ${reason}`);
    });
  });
};

export default registerSocketHandlers;
