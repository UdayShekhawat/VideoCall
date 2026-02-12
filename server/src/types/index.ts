import type { types as mediasoupTypes } from "mediasoup";

// --------------- Utility Types ---------------

/**
 * Standard success/error response used by all socket callbacks.
 * Extend with additional fields per event as needed.
 */
export interface SuccessResponse {
  success: boolean;
  error?: string;
}

/**
 * Typed Socket.IO acknowledgement callback.
 * Every socket event that returns data should use this.
 */
export type SocketCallback<T extends SuccessResponse = SuccessResponse> = (
  response: T,
) => void;

// --------------- Server Config ---------------

export interface CorsConfig {
  origin: string;
  methods: string[];
}

export interface WebRtcTransportConfig {
  listenIps: mediasoupTypes.TransportListenIp[];
  enableUdp: boolean;
  enableTcp: boolean;
  preferUdp: boolean;
  initialAvailableOutgoingBitrate: number;
}

export interface MediasoupWorkerConfig {
  rtcMinPort: number;
  rtcMaxPort: number;
  logLevel: mediasoupTypes.WorkerLogLevel;
  logTags: mediasoupTypes.WorkerLogTag[];
}

export interface MediasoupRouterConfig {
  mediaCodecs: mediasoupTypes.RtpCodecCapability[];
}

export interface MediasoupConfig {
  worker: MediasoupWorkerConfig;
  router: MediasoupRouterConfig;
  webRtcTransport: WebRtcTransportConfig;
  numWorkers: number;
}

// --------------- ICE Servers ---------------

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

// --------------- App Config ---------------

export interface AppConfig {
  port: number;
  cors: CorsConfig;
  mediasoup: MediasoupConfig;
  iceServers: IceServer[];
}

export interface HealthCheckResponse {
  status: string;
}

// --------------- Room Management ---------------

export interface Peer {
  socketId: string;
  name: string;
  sendTransport?: mediasoupTypes.WebRtcTransport;
  recvTransport?: mediasoupTypes.WebRtcTransport;
  producers: Map<string, mediasoupTypes.Producer>;
  consumers: Map<string, mediasoupTypes.Consumer>;
}

export interface Room {
  roomId: string;
  router: mediasoupTypes.Router;
  peers: Map<string, Peer>;
}

export interface CreateRoomPayload {
  roomId: string;
  name: string;
}

export interface JoinRoomPayload {
  roomId: string;
  name: string;
}

export interface LeaveRoomPayload {
  roomId: string;
}

/**
 * Metadata for a producer that already exists when a peer joins.
 * Sent to the joiner so they can immediately consume active streams.
 */
export interface ExistingProducerInfo {
  producerId: string;
  socketId: string;
  peerName: string;
  kind: string;
}

// --------------- Room Responses ---------------

export interface CreateRoomResponse extends SuccessResponse {
  roomId?: string;
  routerRtpCapabilities?: mediasoupTypes.RtpCapabilities;
}

export interface JoinRoomResponse extends SuccessResponse {
  roomId?: string;
  peers?: Pick<Peer, "socketId" | "name">[];
  existingProducers?: ExistingProducerInfo[];
  routerRtpCapabilities?: mediasoupTypes.RtpCapabilities;
}

export interface GetRtpCapabilitiesResponse extends SuccessResponse {
  routerRtpCapabilities?: mediasoupTypes.RtpCapabilities;
}

// --------------- Transport ---------------

export type TransportDirection = "send" | "recv";

export interface CreateTransportPayload {
  roomId: string;
  direction: TransportDirection;
}

export interface CreateTransportResponse extends SuccessResponse {
  id?: string;
  iceParameters?: mediasoupTypes.IceParameters;
  iceCandidates?: mediasoupTypes.IceCandidate[];
  dtlsParameters?: mediasoupTypes.DtlsParameters;
  iceServers?: IceServer[];
}

export interface ConnectTransportPayload {
  roomId: string;
  transportId: string;
  dtlsParameters: mediasoupTypes.DtlsParameters;
}

// --------------- Producer ---------------

export interface ProducePayload {
  roomId: string;
  kind: mediasoupTypes.MediaKind;
  rtpParameters: mediasoupTypes.RtpParameters;
  appData?: Record<string, unknown>;
}

export interface ProduceResponse extends SuccessResponse {
  producerId?: string;
}

export interface CloseProducerPayload {
  roomId: string;
  producerId: string;
}

// --------------- Consumer ---------------

export interface ConsumePayload {
  roomId: string;
  producerId: string;
  rtpCapabilities: mediasoupTypes.RtpCapabilities;
}

export interface ConsumeResponse extends SuccessResponse {
  id?: string;
  producerId?: string;
  kind?: mediasoupTypes.MediaKind;
  rtpParameters?: mediasoupTypes.RtpParameters;
  producerSocketId?: string;
  producerPeerName?: string;
}

export interface ConsumerActionPayload {
  roomId: string;
  consumerId: string;
}

// --------------- Chat ---------------

export interface Message {
  sender: string;
  text: string;
  timestamp: number;
}

export interface SendMessagePayload {
  roomId: string;
  text: string;
}
