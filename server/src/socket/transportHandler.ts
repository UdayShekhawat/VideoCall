import type { Socket } from "socket.io";

import type {
  Room,
  CreateTransportPayload,
  CreateTransportResponse,
  ConnectTransportPayload,
  SuccessResponse,
  SocketCallback,
} from "../types/index.js";
import { createWebRtcTransport } from "../mediasoup/createTransport.js";
import config from "../config.js";

/**
 * Registers WebRTC transport socket events for a single client.
 * Expects the shared rooms Map so it can look up room/peer state.
 */
const registerTransportHandler = (
  socket: Socket,
  rooms: Map<string, Room>,
): void => {
  /**
   * createWebRtcTransport — creates a send or recv transport for the caller.
   * Returns ICE parameters, ICE candidates, and DTLS parameters to the client.
   */
  socket.on(
    "createWebRtcTransport",
    async (
      payload: CreateTransportPayload,
      callback?: SocketCallback<CreateTransportResponse>,
    ): Promise<void> => {
      try {
        const { roomId, direction } = payload;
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

        const transport = await createWebRtcTransport(room.router);

        // Store transport on the peer based on direction
        if (direction === "send") {
          peer.sendTransport = transport;
        } else {
          peer.recvTransport = transport;
        }

        console.log(
          `[Transport] ${peer.name} created ${direction} transport ${transport.id} in room ${roomId}`,
        );

        callback?.({
          success: true,
          id: transport.id,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
          iceServers: config.iceServers,
        });
      } catch (error: unknown) {
        console.error("[Transport] Failed to create transport:", error);
        callback?.({ success: false, error: "Failed to create transport" });
      }
    },
  );

  /**
   * connectTransport — completes the DTLS handshake for an existing transport.
   * The client sends the DTLS parameters it selected; we pass them to mediasoup.
   */
  socket.on(
    "connectTransport",
    async (
      payload: ConnectTransportPayload,
      callback?: SocketCallback<SuccessResponse>,
    ): Promise<void> => {
      try {
        const { roomId, transportId, dtlsParameters } = payload;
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

        // Find the matching transport on this peer
        const transport = [peer.sendTransport, peer.recvTransport].find(
          (t) => t?.id === transportId,
        );

        if (!transport) {
          callback?.({ success: false, error: "Transport not found" });
          return;
        }

        await transport.connect({ dtlsParameters });

        console.log(
          `[Transport] ${peer.name} connected transport ${transportId} in room ${roomId}`,
        );

        callback?.({ success: true });
      } catch (error: unknown) {
        console.error("[Transport] Failed to connect transport:", error);
        callback?.({ success: false, error: "Failed to connect transport" });
      }
    },
  );
};

export default registerTransportHandler;
