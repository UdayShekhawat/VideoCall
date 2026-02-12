import type { Socket } from "socket.io";

import type {
  Room,
  ProducePayload,
  ProduceResponse,
  CloseProducerPayload,
  SocketCallback,
} from "../types/index.js";

/**
 * Registers producer-related socket events for a single client.
 * Expects the shared rooms Map for room/peer lookups.
 */
const registerProducerHandler = (
  socket: Socket,
  rooms: Map<string, Room>,
): void => {
  /**
   * produce — creates a mediasoup Producer on the peer's send transport.
   * Notifies all other peers in the room about the new producer.
   */
  socket.on(
    "produce",
    async (
      payload: ProducePayload,
      callback?: SocketCallback<ProduceResponse>,
    ): Promise<void> => {
      try {
        const { roomId, kind, rtpParameters, appData } = payload;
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

        if (!peer.sendTransport) {
          callback?.({ success: false, error: "Send transport not created" });
          return;
        }

        const producer = await peer.sendTransport.produce({
          kind,
          rtpParameters,
          appData: { ...appData, socketId: socket.id, peerName: peer.name },
        });

        // Store producer keyed by its id
        peer.producers.set(producer.id, producer);

        // Clean up when the producer closes (triggered by transport close or explicit close)
        producer.on("transportclose", (): void => {
          peer.producers.delete(producer.id);
          console.log(
            `[Producer] ${peer.name} producer ${producer.id} (${kind}) closed via transport`,
          );
        });

        // Notify other peers in the room about the new producer
        socket.to(roomId).emit("newProducer", {
          producerId: producer.id,
          socketId: socket.id,
          peerName: peer.name,
          kind,
        });

        console.log(
          `[Producer] ${peer.name} producing ${kind} — producer ${producer.id} in room ${roomId}`,
        );

        callback?.({ success: true, producerId: producer.id });
      } catch (error: unknown) {
        console.error("[Producer] Failed to produce:", error);
        callback?.({ success: false, error: "Failed to create producer" });
      }
    },
  );

  /**
   * closeProducer — explicitly closes a single producer (e.g. mute/camera off).
   * Notifies other peers that the producer is gone.
   */
  socket.on(
    "closeProducer",
    (
      payload: CloseProducerPayload,
      callback?: SocketCallback,
    ): void => {
      try {
        const { roomId, producerId } = payload;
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

        const producer = peer.producers.get(producerId);
        if (!producer) {
          callback?.({ success: false, error: "Producer not found" });
          return;
        }

        const kind = producer.kind;
        producer.close();
        peer.producers.delete(producerId);

        // Notify other peers
        socket.to(roomId).emit("producerClosed", {
          producerId,
          socketId: socket.id,
          peerName: peer.name,
          kind,
        });

        console.log(
          `[Producer] ${peer.name} closed ${kind} producer ${producerId} in room ${roomId}`,
        );

        callback?.({ success: true });
      } catch (error: unknown) {
        console.error("[Producer] Failed to close producer:", error);
        callback?.({ success: false, error: "Failed to close producer" });
      }
    },
  );
};

export default registerProducerHandler;
