import { types as mediasoupTypes } from "mediasoup";

import config from "../config.js";

/**
 * Creates a WebRtcTransport on the given router using the
 * transport settings defined in config.mediasoup.webRtcTransport.
 */
export const createWebRtcTransport = async (
  router: mediasoupTypes.Router,
): Promise<mediasoupTypes.WebRtcTransport> => {
  const { listenIps, enableUdp, enableTcp, preferUdp, initialAvailableOutgoingBitrate } =
    config.mediasoup.webRtcTransport;

  const transport = await router.createWebRtcTransport({
    listenIps,
    enableUdp,
    enableTcp,
    preferUdp,
    initialAvailableOutgoingBitrate,
  });

  console.log(`[Transport] WebRtcTransport ${transport.id} created`);

  return transport;
};
