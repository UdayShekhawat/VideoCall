import { useCallback, useEffect, useRef, useState } from "react";
import type { Consumer, Device, Transport, RtpParameters } from "mediasoup-client/types";
import type { Socket } from "socket.io-client";

import { SOCKET_EVENTS } from "../constants";
import { emitAsync } from "../services/socket";
import type { ProducerInfo, RemotePeerStream, SocketResponse } from "../types";

// --------------- Types ---------------

interface ConsumeResponse extends SocketResponse {
  id?: string;
  producerId?: string;
  kind?: "audio" | "video";
  rtpParameters?: RtpParameters;
  producerSocketId?: string;
  producerPeerName?: string;
}

interface ConsumerClosedPayload {
  consumerId: string;
  producerId: string;
}

interface RemotePeerEntry {
  peerName: string;
  stream: MediaStream;
  consumers: Map<string, Consumer>;
}

interface UseRemoteStreamsReturn {
  remoteStreams: RemotePeerStream[];
  cleanup: () => void;
}

// --------------- Hook ---------------

/**
 * Manages remote media consumption:
 *  - Consumes existing producers when joining a room
 *  - Listens for new producers from other peers
 *  - Creates consumers via recv transport
 *  - Groups tracks per peer into a single MediaStream
 *  - Handles consumer close, producer close, and user leave cleanup
 *  - Prevents duplicate consumers via a consumed-producers set
 */
export const useRemoteStreams = (
  socket: Socket | null,
  roomId: string | null,
  recvTransport: Transport | null,
  device: Device | null,
  existingProducers: ProducerInfo[],
): UseRemoteStreamsReturn => {
  const remotePeersRef = useRef<Map<string, RemotePeerEntry>>(new Map());
  const consumedProducersRef = useRef<Set<string>>(new Set());
  const pendingProducersRef = useRef<ProducerInfo[]>([]);

  const [remoteStreams, setRemoteStreams] = useState<RemotePeerStream[]>([]);

  // Keep latest values in refs so stable callbacks can access them
  const socketRef = useRef(socket);
  const roomIdRef = useRef(roomId);
  const recvTransportRef = useRef(recvTransport);
  const deviceRef = useRef(device);

  useEffect(() => { socketRef.current = socket; }, [socket]);
  useEffect(() => { roomIdRef.current = roomId; }, [roomId]);
  useEffect(() => { recvTransportRef.current = recvTransport; }, [recvTransport]);
  useEffect(() => { deviceRef.current = device; }, [device]);

  /**
   * Push current remotePeersRef into React state so the UI re-renders.
   */
  const syncState = useCallback((): void => {
    const streams: RemotePeerStream[] = [];
    for (const [socketId, entry] of remotePeersRef.current) {
      streams.push({
        socketId,
        peerName: entry.peerName,
        stream: entry.stream,
      });
    }
    setRemoteStreams(streams);
  }, []);

  /**
   * Consume a single remote producer: ask server to create a consumer,
   * then create the client-side consumer and attach its track.
   */
  const consumeProducer = useCallback(
    async (payload: ProducerInfo): Promise<void> => {
      const s = socketRef.current;
      const rid = roomIdRef.current;
      const transport = recvTransportRef.current;
      const dev = deviceRef.current;

      // If not ready yet, queue for later processing
      if (!s || !rid || !transport || !dev) {
        if (!consumedProducersRef.current.has(payload.producerId)) {
          pendingProducersRef.current.push(payload);
        }
        return;
      }

      const { producerId, socketId, peerName } = payload;

      // Prevent duplicate consumption
      if (consumedProducersRef.current.has(producerId)) return;
      consumedProducersRef.current.add(producerId);

      try {
        const res = await emitAsync<ConsumeResponse>(
          s,
          SOCKET_EVENTS.CONSUME,
          { roomId: rid, producerId, rtpCapabilities: dev.rtpCapabilities },
        );

        if (!res.id || !res.rtpParameters || !res.kind) {
          consumedProducersRef.current.delete(producerId);
          console.error("[Remote] Failed to consume:", res.error);
          return;
        }

        const consumer = await transport.consume({
          id: res.id,
          producerId: res.producerId!,
          kind: res.kind,
          rtpParameters: res.rtpParameters,
        });

        // Get or create the peer entry
        let peerEntry = remotePeersRef.current.get(socketId);
        if (!peerEntry) {
          peerEntry = {
            peerName,
            stream: new MediaStream(),
            consumers: new Map(),
          };
          remotePeersRef.current.set(socketId, peerEntry);
        }

        peerEntry.stream.addTrack(consumer.track);
        peerEntry.consumers.set(consumer.id, consumer);

        // Resume on server (consumer was created paused)
        await emitAsync(s, SOCKET_EVENTS.RESUME_CONSUMER, {
          roomId: rid,
          consumerId: consumer.id,
        });

        syncState();
        console.log(
          `[Remote] Consuming ${res.kind} from ${peerName} — consumer ${consumer.id}`,
        );
      } catch (error) {
        consumedProducersRef.current.delete(producerId);
        console.error("[Remote] Error consuming producer:", error);
      }
    },
    [syncState],
  );

  /**
   * Drain any pending producers that arrived before the recv transport was ready.
   */
  const drainPending = useCallback(async (): Promise<void> => {
    const pending = [...pendingProducersRef.current];
    pendingProducersRef.current = [];

    for (const p of pending) {
      await consumeProducer(p);
    }
  }, [consumeProducer]);

  // --- Consume existing producers once transport + device are ready ---
  useEffect(() => {
    if (!recvTransport || !device) return;
    if (existingProducers.length === 0) return;

    const process = async (): Promise<void> => {
      for (const p of existingProducers) {
        await consumeProducer(p);
      }
    };

    void process();
  }, [recvTransport, device, existingProducers, consumeProducer]);

  // --- Process pending queue when transport becomes available ---
  useEffect(() => {
    if (!recvTransport || !device) return;
    if (pendingProducersRef.current.length === 0) return;

    void drainPending();
  }, [recvTransport, device, drainPending]);

  // --- Listen for new producers from other peers ---
  useEffect(() => {
    if (!socket) return;

    const onNewProducer = (payload: ProducerInfo): void => {
      void consumeProducer(payload);
    };

    socket.on(SOCKET_EVENTS.NEW_PRODUCER, onNewProducer);

    return () => {
      socket.off(SOCKET_EVENTS.NEW_PRODUCER, onNewProducer);
    };
  }, [socket, consumeProducer]);

  // --- Handle consumer closed (producer closed or peer disconnected) ---
  useEffect(() => {
    if (!socket) return;

    const onConsumerClosed = (payload: ConsumerClosedPayload): void => {
      consumedProducersRef.current.delete(payload.producerId);

      for (const [socketId, entry] of remotePeersRef.current) {
        const consumer = entry.consumers.get(payload.consumerId);
        if (!consumer) continue;

        entry.stream.removeTrack(consumer.track);
        if (!consumer.closed) consumer.close();
        entry.consumers.delete(payload.consumerId);

        // Remove peer entry if no remaining consumers
        if (entry.consumers.size === 0) {
          remotePeersRef.current.delete(socketId);
        }

        syncState();
        console.log(
          `[Remote] Consumer ${payload.consumerId} closed (producer ${payload.producerId})`,
        );
        break;
      }
    };

    socket.on(SOCKET_EVENTS.CONSUMER_CLOSED, onConsumerClosed);

    return () => {
      socket.off(SOCKET_EVENTS.CONSUMER_CLOSED, onConsumerClosed);
    };
  }, [socket, syncState]);

  // --- Handle user left: clean up all consumers for that peer ---
  useEffect(() => {
    if (!socket) return;

    const onUserLeft = (payload: { socketId: string }): void => {
      const entry = remotePeersRef.current.get(payload.socketId);
      if (!entry) return;

      for (const consumer of entry.consumers.values()) {
        consumedProducersRef.current.delete(consumer.producerId);
        if (!consumer.closed) consumer.close();
      }

      remotePeersRef.current.delete(payload.socketId);
      syncState();
      console.log(`[Remote] Cleaned up streams for peer ${payload.socketId}`);
    };

    socket.on(SOCKET_EVENTS.USER_LEFT, onUserLeft);

    return () => {
      socket.off(SOCKET_EVENTS.USER_LEFT, onUserLeft);
    };
  }, [socket, syncState]);

  // --- Cleanup all remote streams ---
  const cleanup = useCallback((): void => {
    for (const entry of remotePeersRef.current.values()) {
      for (const consumer of entry.consumers.values()) {
        if (!consumer.closed) consumer.close();
      }
    }
    remotePeersRef.current.clear();
    consumedProducersRef.current.clear();
    pendingProducersRef.current = [];
    setRemoteStreams([]);

    console.log("[Remote] All remote streams cleaned up");
  }, []);

  // Auto-cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    remoteStreams,
    cleanup,
  };
};
