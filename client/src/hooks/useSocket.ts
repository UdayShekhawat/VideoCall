import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";

import { connectSocket, disconnectSocket } from "../services/socket";

/**
 * Manages the Socket.IO connection lifecycle.
 * Connects on mount, disconnects on unmount.
 */
export const useSocket = (): { socket: Socket | null; isConnected: boolean } => {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socket = connectSocket();
    socketRef.current = socket;

    const onConnect = (): void => {
      setIsConnected(true);
      console.log("[Socket] Connected:", socket.id);
    };

    const onDisconnect = (): void => {
      setIsConnected(false);
      console.log("[Socket] Disconnected");
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);

    // If already connected (hot reload), set state immediately
    if (socket.connected) {
      setIsConnected(true);
    }

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      disconnectSocket();
    };
  }, []);

  return { socket: socketRef.current, isConnected };
};
