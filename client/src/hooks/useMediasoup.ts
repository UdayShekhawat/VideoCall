import { useCallback, useEffect, useRef, useState } from "react";
import { Device } from "mediasoup-client";
import type {
  Transport,
  RtpCapabilities,
  IceParameters,
  IceCandidate,
  DtlsParameters,
} from "mediasoup-client/types";
import type { Socket } from "socket.io-client";

import { SOCKET_EVENTS } from "../constants";
import { emitAsync } from "../services/socket";
import type { IceServer, SocketResponse } from "../types";

// --------------- Types ---------------

interface UseMediasoupReturn {
  device: Device | null;
  sendTransport: Transport | null;
  recvTransport: Transport | null;
  isDeviceLoaded: boolean;
  setupDevice: () => Promise<void>;
  cleanup: () => void;
}

interface TransportResponse extends SocketResponse {
  id?: string;
  iceParameters?: IceParameters;
  iceCandidates?: IceCandidate[];
  dtlsParameters?: DtlsParameters;
  iceServers?: IceServer[];
}

interface RtpCapabilitiesResponse extends SocketResponse {
  routerRtpCapabilities: RtpCapabilities;
}

interface ProduceAckResponse extends SocketResponse {
  producerId?: string;
}

/**
 * Manages mediasoup-client Device, send transport, and recv transport.
 * Call `setupDevice()` after joining a room.
 */
export const useMediasoup = (
  socket: Socket | null,
  roomId: string | null,
): UseMediasoupReturn => {
  const deviceRef = useRef<Device | null>(null);
  const sendTransportRef = useRef<Transport | null>(null);
  const recvTransportRef = useRef<Transport | null>(null);
  const [isDeviceLoaded, setIsDeviceLoaded] = useState(false);

  /**
   * Creates a client-side transport (send or recv) by requesting
   * parameters from the server, then wiring up `connect` and
   * (for send) `produce` events.
   */
  const createTransport = useCallback(
    async (direction: "send" | "recv"): Promise<Transport> => {
      if (!socket || !roomId || !deviceRef.current) {
        throw new Error("Socket, roomId, or device not available");
      }

      const res = await emitAsync<TransportResponse>(
        socket,
        SOCKET_EVENTS.CREATE_WEBRTC_TRANSPORT,
        { roomId, direction },
      );

      const device = deviceRef.current;

      const iceServers: RTCIceServer[] = (res.iceServers ?? []).map(
        (s): RTCIceServer => ({
          urls: s.urls,
          username: s.username,
          credential: s.credential,
        }),
      );

      const transportOptions = {
        id: res.id!,
        iceParameters: res.iceParameters!,
        iceCandidates: res.iceCandidates!,
        dtlsParameters: res.dtlsParameters!,
        iceServers,
      };

      const transport =
        direction === "send"
          ? device.createSendTransport(transportOptions)
          : device.createRecvTransport(transportOptions);

      // --- connect event: send DTLS parameters to server ---
      transport.on(
        "connect",
        (
          { dtlsParameters }: { dtlsParameters: DtlsParameters },
          callback: () => void,
          errback: (err: Error) => void,
        ): void => {
          emitAsync(socket, SOCKET_EVENTS.CONNECT_TRANSPORT, {
            roomId,
            transportId: transport.id,
            dtlsParameters,
          })
            .then(() => callback())
            .catch((err: Error) => errback(err));
        },
      );

      // --- produce event (send transport only): forward to server ---
      if (direction === "send") {
        transport.on(
          "produce",
          (
            { kind, rtpParameters, appData }: {
              kind: string;
              rtpParameters: Record<string, unknown>;
              appData: Record<string, unknown>;
            },
            callback: (params: { id: string }) => void,
            errback: (err: Error) => void,
          ): void => {
            emitAsync<ProduceAckResponse>(
              socket,
              SOCKET_EVENTS.PRODUCE,
              { roomId, kind, rtpParameters, appData },
            )
              .then((produceRes) => callback({ id: produceRes.producerId! }))
              .catch((err: Error) => errback(err));
          },
        );
      }

      console.log(`[Mediasoup] ${direction} transport created: ${transport.id}`);
      return transport;
    },
    [socket, roomId],
  );

  /**
   * Full device setup sequence:
   * 1. Load router RTP capabilities
   * 2. Create Device and load it
   * 3. Create send + recv transports
   */
  const setupDevice = useCallback(async (): Promise<void> => {
    if (!socket || !roomId) {
      throw new Error("Socket or roomId not available");
    }

    // 1. Get router RTP capabilities
    const { routerRtpCapabilities } = await emitAsync<RtpCapabilitiesResponse>(
      socket,
      SOCKET_EVENTS.GET_ROUTER_RTP_CAPABILITIES,
      { roomId },
    );

    // 2. Create and load device
    const device = new Device();
    await device.load({ routerRtpCapabilities });
    deviceRef.current = device;

    console.log("[Mediasoup] Device loaded with RTP capabilities");

    // 3. Create transports
    sendTransportRef.current = await createTransport("send");
    recvTransportRef.current = await createTransport("recv");

    // Mark as loaded AFTER transports so refs are populated before re-render
    setIsDeviceLoaded(true);

    console.log("[Mediasoup] Send and recv transports ready");
  }, [socket, roomId, createTransport]);

  /**
   * Cleanup: close transports and reset refs.
   */
  const cleanup = useCallback((): void => {
    if (sendTransportRef.current) {
      sendTransportRef.current.close();
      sendTransportRef.current = null;
    }
    if (recvTransportRef.current) {
      recvTransportRef.current.close();
      recvTransportRef.current = null;
    }
    deviceRef.current = null;
    setIsDeviceLoaded(false);

    console.log("[Mediasoup] Cleaned up device and transports");
  }, []);

  // Auto-cleanup on unmount or when leaving room
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    device: deviceRef.current,
    sendTransport: sendTransportRef.current,
    recvTransport: recvTransportRef.current,
    isDeviceLoaded,
    setupDevice,
    cleanup,
  };
};
