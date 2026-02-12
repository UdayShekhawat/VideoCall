import "dotenv/config";
import os from "os";
import { types as mediasoupTypes } from "mediasoup";

import { AppConfig, IceServer } from "./types/index.js";

// --------------- ICE Server Builder ---------------

const buildIceServers = (): IceServer[] => {
  const servers: IceServer[] = [];

  // STUN — free Google server as default; override via env
  const stunUrl = process.env.STUN_URL || "stun:stun.l.google.com:19302";
  servers.push({ urls: stunUrl });

  // TURN — only added when URL is provided (credentials required)
  const turnUrl = process.env.TURN_URL;
  const turnUsername = process.env.TURN_USERNAME;
  const turnPassword = process.env.TURN_PASSWORD;

  if (turnUrl && turnUsername && turnPassword) {
    servers.push({
      urls: turnUrl,
      username: turnUsername,
      credential: turnPassword,
    });
  }

  return servers;
};

// --------------- App Config ---------------

const config: AppConfig = {
  port: parseInt(process.env.PORT ?? "4000", 10),
  cors: {
    origin: "*",
    // origin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
    methods: ["GET", "POST"],
  },
  iceServers: buildIceServers(),
  mediasoup: {
    worker: {
      rtcMinPort: 2000,
      rtcMaxPort: 2100,
      logLevel: "warn" as mediasoupTypes.WorkerLogLevel,
      logTags: [
        "info",
        "ice",
        "dtls",
        "rtp",
        "srtp",
        "rtcp",
      ] as mediasoupTypes.WorkerLogTag[],
    },
    router: {
      mediaCodecs: [
        {
          kind: "audio" as mediasoupTypes.MediaKind,
          mimeType: "audio/opus",
          clockRate: 48000,
          channels: 2,
        },
        {
          kind: "video" as mediasoupTypes.MediaKind,
          mimeType: "video/VP8",
          clockRate: 90000,
          parameters: {
            "x-google-start-bitrate": 1000,
          },
        },
      ] as mediasoupTypes.RtpCodecCapability[],
    },
    webRtcTransport: {
      listenIps: [
        {
          ip: process.env.MEDIASOUP_LISTEN_IP ?? "0.0.0.0",
          announcedIp: process.env.MEDIASOUP_ANNOUNCED_IP ?? "127.0.0.1",
        },
      ],
      enableUdp: true,
      enableTcp: true,
      preferUdp: true,
      initialAvailableOutgoingBitrate: 1_000_000,
    },
    // One worker per CPU core (capped via env if needed)
    numWorkers: parseInt(
      process.env.MEDIASOUP_WORKERS || String(os.cpus().length),
      10,
    ),
  },
};

export default config;
