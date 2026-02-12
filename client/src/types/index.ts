/**
 * Shared client-side type definitions.
 *
 * These types mirror or complement server-side types and are used
 * across hooks, services, and components.
 */

// --------------- Socket ---------------

/**
 * Base shape of every socket acknowledgement response.
 * Specific events extend this with additional fields.
 */
export interface SocketResponse {
  success: boolean;
  error?: string;
}

// --------------- ICE Servers ---------------

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

// --------------- Chat ---------------

export interface Message {
  sender: string;
  text: string;
  timestamp: number;
}

// --------------- Room ---------------

export interface PeerInfo {
  socketId: string;
  name: string;
}

export interface ProducerInfo {
  producerId: string;
  socketId: string;
  peerName: string;
  kind: "audio" | "video";
}

// --------------- Remote Streams ---------------

export interface RemotePeerStream {
  socketId: string;
  peerName: string;
  stream: MediaStream;
}
