import type { Socket } from "socket.io";

import type {
  Room,
  ConsumePayload,
  ConsumeResponse,
  ConsumerActionPayload,
  SocketCallback,
} from "../types/index.js";

/**
 * Registers consumer-related socket events for a single client.
 * Expects the shared rooms Map for room/peer lookups.
 */
const registerConsumerHandler = (
  socket: Socket,
  rooms: Map<string, Room>,
): void => {
  /**
   * consume — creates a mediasoup Consumer on the peer's recv transport
   * so the client can receive a remote producer's media.
   *
   * Flow:
   *  1. Validate room, peer, recv transport, and producer existence.
   *  2. Check router.canConsume() for codec compatibility.
   *  3. Create consumer (paused by default — client must resume after setup).
   *  4. Wire up lifecycle events (producerclose, transportclose).
   *  5. Return consumer parameters to the client.
   */
  socket.on(
    "consume",
    async (
      payload: ConsumePayload,
      callback?: SocketCallback<ConsumeResponse>,
    ): Promise<void> => {
      try {
        const { roomId, producerId, rtpCapabilities } = payload;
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

        if (!peer.recvTransport) {
          callback?.({ success: false, error: "Recv transport not created" });
          return;
        }

        // Check codec compatibility before creating consumer
        if (
          !room.router.canConsume({ producerId, rtpCapabilities })
        ) {
          callback?.({ success: false, error: "Cannot consume — incompatible RTP capabilities" });
          return;
        }

        const consumer = await peer.recvTransport.consume({
          producerId,
          rtpCapabilities,
          paused: true, // start paused — client resumes after setup
        });

        // Store consumer keyed by its id
        peer.consumers.set(consumer.id, consumer);

        // Find the producer's owner for metadata
        let producerSocketId = "";
        let producerPeerName = "";
        for (const [socketId, p] of room.peers) {
          if (p.producers.has(producerId)) {
            producerSocketId = socketId;
            producerPeerName = p.name;
            break;
          }
        }

        // --- Lifecycle events ---

        // Producer was closed (explicit or owner disconnected)
        consumer.on("producerclose", (): void => {
          peer.consumers.delete(consumer.id);
          consumer.close();

          socket.emit("consumerClosed", {
            consumerId: consumer.id,
            producerId,
          });

          console.log(
            `[Consumer] Consumer ${consumer.id} closed — producer ${producerId} closed`,
          );
        });

        // Transport was closed (peer disconnecting)
        consumer.on("transportclose", (): void => {
          peer.consumers.delete(consumer.id);
          console.log(
            `[Consumer] Consumer ${consumer.id} closed via transport`,
          );
        });

        console.log(
          `[Consumer] ${peer.name} consuming ${consumer.kind} from ${producerPeerName} — consumer ${consumer.id}`,
        );

        callback?.({
          success: true,
          id: consumer.id,
          producerId,
          kind: consumer.kind,
          rtpParameters: consumer.rtpParameters,
          producerSocketId,
          producerPeerName,
        });
      } catch (error: unknown) {
        console.error("[Consumer] Failed to consume:", error);
        callback?.({ success: false, error: "Failed to create consumer" });
      }
    },
  );

  /**
   * resumeConsumer — resumes a paused consumer (client calls after setup).
   */
  socket.on(
    "resumeConsumer",
    async (
      payload: ConsumerActionPayload,
      callback?: SocketCallback,
    ): Promise<void> => {
      try {
        const { roomId, consumerId } = payload;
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

        const consumer = peer.consumers.get(consumerId);
        if (!consumer) {
          callback?.({ success: false, error: "Consumer not found" });
          return;
        }

        await consumer.resume();

        console.log(
          `[Consumer] ${peer.name} resumed consumer ${consumerId}`,
        );

        callback?.({ success: true });
      } catch (error: unknown) {
        console.error("[Consumer] Failed to resume consumer:", error);
        callback?.({ success: false, error: "Failed to resume consumer" });
      }
    },
  );

  /**
   * pauseConsumer — pauses an active consumer.
   */
  socket.on(
    "pauseConsumer",
    async (
      payload: ConsumerActionPayload,
      callback?: SocketCallback,
    ): Promise<void> => {
      try {
        const { roomId, consumerId } = payload;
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

        const consumer = peer.consumers.get(consumerId);
        if (!consumer) {
          callback?.({ success: false, error: "Consumer not found" });
          return;
        }

        await consumer.pause();

        console.log(
          `[Consumer] ${peer.name} paused consumer ${consumerId}`,
        );

        callback?.({ success: true });
      } catch (error: unknown) {
        console.error("[Consumer] Failed to pause consumer:", error);
        callback?.({ success: false, error: "Failed to pause consumer" });
      }
    },
  );

  /**
   * closeConsumer — explicitly closes a consumer.
   */
  socket.on(
    "closeConsumer",
    (
      payload: ConsumerActionPayload,
      callback?: SocketCallback,
    ): void => {
      try {
        const { roomId, consumerId } = payload;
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

        const consumer = peer.consumers.get(consumerId);
        if (!consumer) {
          callback?.({ success: false, error: "Consumer not found" });
          return;
        }

        consumer.close();
        peer.consumers.delete(consumerId);

        console.log(
          `[Consumer] ${peer.name} closed consumer ${consumerId}`,
        );

        callback?.({ success: true });
      } catch (error: unknown) {
        console.error("[Consumer] Failed to close consumer:", error);
        callback?.({ success: false, error: "Failed to close consumer" });
      }
    },
  );
};

export default registerConsumerHandler;
