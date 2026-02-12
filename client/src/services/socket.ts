import { io, type Socket } from "socket.io-client";

import { SERVER_URL } from "../constants";
import type { SocketResponse } from "../types";

let socket: Socket | null = null;

/**
 * Returns the singleton Socket.IO instance.
 * Creates the connection on first call; subsequent calls return the same socket.
 */
export const getSocket = (): Socket => {
  if (!socket) {
    socket = io(SERVER_URL, {
      autoConnect: false,
    });
  }
  return socket;
};

/**
 * Connects the socket if not already connected.
 */
export const connectSocket = (): Socket => {
  const s = getSocket();
  if (!s.connected) {
    s.connect();
  }
  return s;
};

/**
 * Disconnects and resets the socket instance.
 */
export const disconnectSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};

/**
 * Type guard that narrows an unknown response to SocketResponse.
 */
const isSocketResponse = (value: unknown): value is SocketResponse =>
  typeof value === "object" &&
  value !== null &&
  "success" in value &&
  typeof (value as SocketResponse).success === "boolean";

/**
 * Emit a socket event and return the callback result as a Promise.
 * Rejects when the server responds with `success: false`.
 */
export const emitAsync = <T extends SocketResponse = SocketResponse>(
  s: Socket,
  event: string,
  payload: Record<string, unknown>,
): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    s.emit(event, payload, (response: T): void => {
      if (isSocketResponse(response) && !response.success) {
        reject(new Error(response.error ?? "Unknown error"));
      } else {
        resolve(response);
      }
    });
  });
