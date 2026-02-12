import { useCallback, useEffect, useState } from "react";
import type { Socket } from "socket.io-client";

import { SOCKET_EVENTS } from "../constants";
import type { PeerInfo, ProducerInfo, SocketResponse } from "../types";

interface CreateRoomResponse extends SocketResponse {
  roomId?: string;
}

interface JoinRoomResponse extends SocketResponse {
  roomId?: string;
  peers?: PeerInfo[];
  existingProducers?: ProducerInfo[];
}

interface UseRoomReturn {
  roomId: string | null;
  peers: PeerInfo[];
  existingProducers: ProducerInfo[];
  isInRoom: boolean;
  createRoom: (roomId: string, name: string) => void;
  joinRoom: (roomId: string, name: string) => void;
  leaveRoom: () => void;
  error: string | null;
}

/**
 * Manages room state: create, join, leave, and peer tracking.
 */
export const useRoom = (socket: Socket | null): UseRoomReturn => {
  const [roomId, setRoomId] = useState<string | null>(null);
  const [peers, setPeers] = useState<PeerInfo[]>([]);
  const [existingProducers, setExistingProducers] = useState<ProducerInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const createRoom = useCallback(
    (id: string, name: string) => {
      if (!socket) return;
      setError(null);

      socket.emit(
        SOCKET_EVENTS.CREATE_ROOM,
        { roomId: id, name },
        (res: CreateRoomResponse): void => {
          if (res.success) {
            setRoomId(res.roomId ?? id);
            setPeers([]);
          } else {
            setError(res.error ?? "Failed to create room");
          }
        },
      );
    },
    [socket],
  );

  const joinRoom = useCallback(
    (id: string, name: string) => {
      if (!socket) return;
      setError(null);

      socket.emit(
        SOCKET_EVENTS.JOIN_ROOM,
        { roomId: id, name },
        (res: JoinRoomResponse): void => {
          if (res.success) {
            setRoomId(res.roomId ?? id);
            setPeers(res.peers ?? []);
            setExistingProducers(res.existingProducers ?? []);
          } else {
            setError(res.error ?? "Failed to join room");
          }
        },
      );
    },
    [socket],
  );

  const leaveRoom = useCallback(() => {
    if (!socket || !roomId) return;

    socket.emit(
      SOCKET_EVENTS.LEAVE_ROOM,
      { roomId },
      (_res: SocketResponse): void => {
        setRoomId(null);
        setPeers([]);
        setExistingProducers([]);
      },
    );
  }, [socket, roomId]);

  // Listen for peer join/leave events
  useEffect(() => {
    if (!socket) return;

    const onNewUser = (data: PeerInfo): void => {
      setPeers((prev) => [...prev, data]);
    };

    const onUserLeft = (data: { socketId: string }): void => {
      setPeers((prev) => prev.filter((p) => p.socketId !== data.socketId));
    };

    socket.on(SOCKET_EVENTS.NEW_USER_JOINED, onNewUser);
    socket.on(SOCKET_EVENTS.USER_LEFT, onUserLeft);

    return () => {
      socket.off(SOCKET_EVENTS.NEW_USER_JOINED, onNewUser);
      socket.off(SOCKET_EVENTS.USER_LEFT, onUserLeft);
    };
  }, [socket]);

  return {
    roomId,
    peers,
    existingProducers,
    isInRoom: roomId !== null,
    createRoom,
    joinRoom,
    leaveRoom,
    error,
  };
};
