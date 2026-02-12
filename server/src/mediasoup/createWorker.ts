import { createWorker, types as mediasoupTypes } from "mediasoup";

import config from "../config.js";

// Pool of workers — round-robin assignment to rooms
const workers: mediasoupTypes.Worker[] = [];
let nextWorkerIndex = 0;

/**
 * Creates all mediasoup workers based on config.mediasoup.numWorkers.
 * Should be called once at server startup.
 */
export const initWorkers = async (): Promise<void> => {
  const { numWorkers, worker: workerSettings } = config.mediasoup;

  for (let i = 0; i < numWorkers; i++) {
    const worker = await createWorker({
      rtcMinPort: workerSettings.rtcMinPort,
      rtcMaxPort: workerSettings.rtcMaxPort,
      logLevel: workerSettings.logLevel,
      logTags: workerSettings.logTags,
    });

    worker.on("died", (): void => {
      console.error(`[Mediasoup] Worker ${worker.pid} died — exiting process`);
      process.exit(1);
    });

    workers.push(worker);
    console.log(`[Mediasoup] Worker ${worker.pid} created (${i + 1}/${numWorkers})`);
  }
};

/**
 * Returns the next worker from the pool using round-robin.
 * Throws if no workers have been initialised.
 */
const getNextWorker = (): mediasoupTypes.Worker => {
  if (workers.length === 0) {
    throw new Error("[Mediasoup] No workers available — call initWorkers() first");
  }

  const worker = workers[nextWorkerIndex];
  nextWorkerIndex = (nextWorkerIndex + 1) % workers.length;
  return worker;
};

/**
 * Creates a new mediasoup Router on the next available worker
 * using the media codecs defined in config.
 */
export const createRouter = async (): Promise<mediasoupTypes.Router> => {
  const worker = getNextWorker();
  const router = await worker.createRouter({
    mediaCodecs: config.mediasoup.router.mediaCodecs,
  });

  console.log(`[Mediasoup] Router ${router.id} created on worker ${worker.pid}`);
  return router;
};
