import type { Socket } from "socket.io";

import type { Room, Message, SendMessagePayload, SocketCallback } from "../types/index.js";

/**
 * Registers chat-related socket events for a single client.
 *
 * Events:
 *  - sendMessage: client sends a chat message → server broadcasts to the room
 */
const registerChatHandler = (
  socket: Socket,
  rooms: Map<string, Room>,
): void => {
  /**
   * sendMessage — broadcasts a fully typed Message to all peers in the room
   * (including the sender, so every client receives a consistent object).
   */
  socket.on(
    "sendMessage",
    (
      payload: SendMessagePayload,
      callback?: SocketCallback,
    ): void => {
      try {
        const { roomId, text } = payload;
        const room = rooms.get(roomId);

        if (!room) {
          callback?.({ success: false, error: "Room does not exist" });
          return;
        }

        const peer = room.peers.get(socket.id);
        if (!peer) {
          callback?.({ success: false, error: "Peer not found in room" });
          return;
        }

        if (!text.trim()) {
          callback?.({ success: false, error: "Message text is empty" });
          return;
        }

        const message: Message = {
          sender: peer.name,
          text: text.trim(),
          timestamp: Date.now(),
        };

        // Broadcast to every socket in the room (including sender)
        socket.to(roomId).emit("newMessage", message);

        console.log(`[Chat] ${peer.name} in room ${roomId}: ${message.text}`);
        callback?.({ success: true });
      } catch (error: unknown) {
        console.error("[Chat] Failed to send message:", error);
        callback?.({ success: false, error: "Failed to send message" });
      }
    },
  );
};

export default registerChatHandler;
