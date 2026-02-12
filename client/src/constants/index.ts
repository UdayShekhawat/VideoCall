export const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? "http://localhost:4000";

export const SOCKET_EVENTS = {
  // Room
  CREATE_ROOM: "createRoom",
  JOIN_ROOM: "joinRoom",
  LEAVE_ROOM: "leaveRoom",
  NEW_USER_JOINED: "newUserJoined",
  USER_LEFT: "userLeft",
  GET_ROUTER_RTP_CAPABILITIES: "getRouterRtpCapabilities",

  // Transport
  CREATE_WEBRTC_TRANSPORT: "createWebRtcTransport",
  CONNECT_TRANSPORT: "connectTransport",

  // Producer
  PRODUCE: "produce",
  CLOSE_PRODUCER: "closeProducer",
  NEW_PRODUCER: "newProducer",
  PRODUCER_CLOSED: "producerClosed",

  // Consumer
  CONSUME: "consume",
  RESUME_CONSUMER: "resumeConsumer",
  PAUSE_CONSUMER: "pauseConsumer",
  CLOSE_CONSUMER: "closeConsumer",
  CONSUMER_CLOSED: "consumerClosed",

  // Chat
  SEND_MESSAGE: "sendMessage",
  NEW_MESSAGE: "newMessage",
} as const;
