import { useCallback, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";

import { SOCKET_EVENTS } from "../constants";
import type { Message, SocketResponse } from "../types";

// --------------- Types ---------------

interface UseChatReturn {
  messages: Message[];
  sendMessage: (text: string) => void;
}

// --------------- Hook ---------------

/**
 * Manages real-time chat for the current room.
 *  - Sends messages via socket (sendMessage event)
 *  - Receives messages from other peers (newMessage event)
 *  - Adds own messages optimistically to the local list
 *  - Clears messages when leaving the room
 */
export const useChat = (
  socket: Socket | null,
  roomId: string | null,
  localName: string,
): UseChatReturn => {
  const [messages, setMessages] = useState<Message[]>([]);

  /**
   * Send a chat message to the room.
   * The message is added locally right away (optimistic) and emitted to the server.
   */
  const sendMessage = useCallback(
    (text: string): void => {
      if (!socket || !roomId || !text.trim()) return;

      const message: Message = {
        sender: localName,
        text: text.trim(),
        timestamp: Date.now(),
      };

      // Optimistic local append
      setMessages((prev) => [...prev, message]);

      socket.emit(
        SOCKET_EVENTS.SEND_MESSAGE,
        { roomId, text: text.trim() },
        (res: SocketResponse): void => {
          if (!res.success) {
            console.error("[Chat] Failed to send:", res.error);
          }
        },
      );
    },
    [socket, roomId, localName],
  );

  // Listen for incoming messages from other peers
  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (message: Message): void => {
      setMessages((prev) => [...prev, message]);
    };

    socket.on(SOCKET_EVENTS.NEW_MESSAGE, onNewMessage);

    return () => {
      socket.off(SOCKET_EVENTS.NEW_MESSAGE, onNewMessage);
    };
  }, [socket]);

  // Clear messages when leaving the room
  useEffect(() => {
    if (!roomId) {
      setMessages([]);
    }
  }, [roomId]);

  return { messages, sendMessage };
};
