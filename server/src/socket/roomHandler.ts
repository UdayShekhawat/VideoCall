import type { Server, Socket } from "socket.io";

import type {
  Room,
  Peer,
  CreateRoomPayload,
  JoinRoomPayload,
  LeaveRoomPayload,
  ExistingProducerInfo,
  CreateRoomResponse,
  JoinRoomResponse,
  GetRtpCapabilitiesResponse,
  SuccessResponse,
  SocketCallback,
} from "../types/index.js";
import { createRouter } from "../mediasoup/index.js";

// --------------- In-Memory Room Store ---------------
export const rooms: Map<string, Room> = new Map();

// --------------- Helpers ---------------

/**
 * Find the roomId a socket currently belongs to.
 * Returns undefined when the socket is not in any room.
 */
const findRoomBySocketId = (socketId: string): string | undefined => {
  for (const [roomId, room] of rooms) {
    if (room.peers.has(socketId)) {
      return roomId;
    }
  }
  return undefined;
};

/**
 * Close all mediasoup consumers owned by a peer.
 */
const closePeerConsumers = (peer: Peer): void => {
  for (const consumer of peer.consumers.values()) {
    if (!consumer.closed) {
      consumer.close();
    }
  }
  peer.consumers.clear();
};

/**
 * Close all mediasoup producers owned by a peer.
 */
const closePeerProducers = (peer: Peer): void => {
  for (const producer of peer.producers.values()) {
    if (!producer.closed) {
      producer.close();
    }
  }
  peer.producers.clear();
};

/**
 * Close all mediasoup resources owned by a peer.
 * Order: consumers → producers → transports (innermost dependencies first).
 */
const closePeerMedia = (peer: Peer): void => {
  closePeerConsumers(peer);
  closePeerProducers(peer);

  if (peer.sendTransport && !peer.sendTransport.closed) {
    peer.sendTransport.close();
  }
  if (peer.recvTransport && !peer.recvTransport.closed) {
    peer.recvTransport.close();
  }
};

/**
 * Remove a peer from its room. Closes the peer's transports.
 * Cleans up the room (and closes its router) if empty.
 * Returns the roomId and peer that was removed (if any).
 */
const removePeerFromRoom = (
  socketId: string,
): { roomId: string; peer: Peer } | undefined => {
  const roomId = findRoomBySocketId(socketId);
  if (!roomId) return undefined;

  const room = rooms.get(roomId);
  if (!room) return undefined;

  const peer = room.peers.get(socketId);
  if (!peer) return undefined;

  closePeerMedia(peer);
  room.peers.delete(socketId);

  // Clean up empty rooms and close their mediasoup router
  if (room.peers.size === 0) {
    room.router.close();
    rooms.delete(roomId);
    console.log(`[Room] Room ${roomId} deleted (empty) — router closed`);
  }

  return { roomId, peer };
};

// --------------- Socket Handler ---------------

const registerRoomHandler = (_io: Server, socket: Socket): void => {
  /**
   * createRoom — creates a new room with a mediasoup router and adds the creator as the first peer.
   */
  socket.on("createRoom", async (payload: CreateRoomPayload, callback?: SocketCallback<CreateRoomResponse>): Promise<void> => {
    try {
      const { roomId, name } = payload;

      if (rooms.has(roomId)) {
        callback?.({ success: false, error: "Room already exists" });
        return;
      }

      const router = await createRouter();
      const peer: Peer = { socketId: socket.id, name, producers: new Map(), consumers: new Map() };

      const room: Room = {
        roomId,
        router,
        peers: new Map([[socket.id, peer]]),
      };

      rooms.set(roomId, room);
      socket.join(roomId);

      console.log(`[Room] ${name} created room ${roomId} (router ${router.id})`);
      callback?.({ success: true, roomId, routerRtpCapabilities: router.rtpCapabilities });
    } catch (error: unknown) {
      console.error("[Room] Failed to create room:", error);
      callback?.({ success: false, error: "Failed to create room" });
    }
  });

  /**
   * joinRoom — adds the user to an existing room and broadcasts to others.
   */
  socket.on("joinRoom", (payload: JoinRoomPayload, callback?: SocketCallback<JoinRoomResponse>): void => {
    const { roomId, name } = payload;
    const room = rooms.get(roomId);

    if (!room) {
      callback?.({ success: false, error: "Room does not exist" });
      return;
    }

    const peer: Peer = { socketId: socket.id, name, producers: new Map(), consumers: new Map() };
    room.peers.set(socket.id, peer);
    socket.join(roomId);

    // Notify existing peers
    socket.to(roomId).emit("newUserJoined", {
      socketId: socket.id,
      name,
    });

    // Return the list of existing peers (excluding self) so the joiner knows who's already in the room
    const existingPeers = Array.from(room.peers.values())
      .filter((p) => p.socketId !== socket.id)
      .map((p) => ({ socketId: p.socketId, name: p.name }));

    // Collect existing producers from other peers so the joiner can consume them
    const existingProducers: ExistingProducerInfo[] = [];

    for (const [sid, p] of room.peers) {
      if (sid === socket.id) continue;
      for (const [producerId, producer] of p.producers) {
        existingProducers.push({
          producerId,
          socketId: sid,
          peerName: p.name,
          kind: producer.kind,
        });
      }
    }

    console.log(`[Room] ${name} joined room ${roomId}`);
    callback?.({
      success: true,
      roomId,
      peers: existingPeers,
      existingProducers,
      routerRtpCapabilities: room.router.rtpCapabilities,
    });
  });

  /**
   * getRouterRtpCapabilities — returns the router's RTP capabilities for the room.
   * Needed by mediasoup-client Device.load().
   */
  socket.on("getRouterRtpCapabilities", (payload: { roomId: string }, callback?: SocketCallback<GetRtpCapabilitiesResponse>): void => {
    const room = rooms.get(payload.roomId);

    if (!room) {
      callback?.({ success: false, error: "Room does not exist" });
      return;
    }

    callback?.({ success: true, routerRtpCapabilities: room.router.rtpCapabilities });
  });

  /**
   * leaveRoom — voluntarily leave a room.
   */
  socket.on("leaveRoom", (payload: LeaveRoomPayload, callback?: SocketCallback<SuccessResponse>): void => {
    const { roomId } = payload;
    const room = rooms.get(roomId);

    if (!room || !room.peers.has(socket.id)) {
      callback?.({ success: false, error: "Not in this room" });
      return;
    }

    const peer = room.peers.get(socket.id);
    if (peer) {
      closePeerMedia(peer);
    }
    room.peers.delete(socket.id);
    socket.leave(roomId);

    // Notify remaining peers
    socket.to(roomId).emit("userLeft", {
      socketId: socket.id,
      name: peer?.name,
    });

    // Clean up empty rooms and close their mediasoup router
    if (room.peers.size === 0) {
      room.router.close();
      rooms.delete(roomId);
      console.log(`[Room] Room ${roomId} deleted (empty) — router closed`);
    }

    console.log(`[Room] ${peer?.name} left room ${roomId}`);
    callback?.({ success: true });
  });

  /**
   * disconnect — clean up when a socket drops unexpectedly.
   */
  socket.on("disconnect", (): void => {
    const result = removePeerFromRoom(socket.id);
    if (!result) return;

    const { roomId, peer } = result;

    socket.to(roomId).emit("userLeft", {
      socketId: socket.id,
      name: peer.name,
    });

    console.log(`[Room] ${peer.name} disconnected from room ${roomId}`);
  });
};

export default registerRoomHandler;
