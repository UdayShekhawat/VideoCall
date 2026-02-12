import { useCallback, useEffect, useRef, useState } from "react";
import type { Producer, Transport } from "mediasoup-client/types";

interface UseLocalMediaReturn {
  localStream: MediaStream | null;
  isMicEnabled: boolean;
  isCamEnabled: boolean;
  isProducing: boolean;
  isScreenSharing: boolean;
  startMedia: () => Promise<void>;
  toggleMic: () => void;
  toggleCam: () => void;
  toggleScreenShare: () => Promise<void>;
  cleanup: () => void;
}

/**
 * Manages local camera, microphone, and screen sharing:
 *  - getUserMedia / getDisplayMedia
 *  - Produce audio/video via sendTransport
 *  - Mute/unmute mic, camera on/off
 *  - Screen share: replaces video track in producer, restores camera on stop
 *  - Cleanup on unmount
 */
export const useLocalMedia = (
  sendTransport: Transport | null,
): UseLocalMediaReturn => {
  const streamRef = useRef<MediaStream | null>(null);
  const audioProducerRef = useRef<Producer | null>(null);
  const videoProducerRef = useRef<Producer | null>(null);

  // Screen sharing refs
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const camWasEnabledRef = useRef(true);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isMicEnabled, setIsMicEnabled] = useState(true);
  const [isCamEnabled, setIsCamEnabled] = useState(true);
  const [isProducing, setIsProducing] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

  /**
   * Build a new MediaStream from the current audio tracks + a given video track.
   * Updates both the ref and the state so the video element re-renders.
   */
  const rebuildLocalStream = useCallback((videoTrack: MediaStreamTrack): void => {
    const audioTracks = streamRef.current?.getAudioTracks() ?? [];
    const newStream = new MediaStream([...audioTracks, videoTrack]);
    streamRef.current = newStream;
    setLocalStream(newStream);
  }, []);

  /**
   * Request camera + microphone, then produce both tracks via the send transport.
   */
  const startMedia = useCallback(async (): Promise<void> => {
    if (!sendTransport) {
      throw new Error("Send transport not available");
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
    });

    streamRef.current = stream;
    setLocalStream(stream);

    // --- Produce audio ---
    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
      const audioProducer = await sendTransport.produce({
        track: audioTrack,
        appData: { mediaType: "audio" },
      });

      audioProducer.on("transportclose", (): void => {
        audioProducerRef.current = null;
      });

      audioProducerRef.current = audioProducer;
      console.log("[Media] Audio producer created:", audioProducer.id);
    }

    // --- Produce video ---
    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      const videoProducer = await sendTransport.produce({
        track: videoTrack,
        appData: { mediaType: "video" },
      });

      videoProducer.on("transportclose", (): void => {
        videoProducerRef.current = null;
      });

      videoProducerRef.current = videoProducer;
      console.log("[Media] Video producer created:", videoProducer.id);
    }

    setIsProducing(true);
    setIsMicEnabled(true);
    setIsCamEnabled(true);
    console.log("[Media] Local media started and producing");
  }, [sendTransport]);

  /**
   * Toggle microphone: pauses/resumes the audio producer
   * and disables/enables the audio track.
   */
  const toggleMic = useCallback((): void => {
    const audioTrack = streamRef.current?.getAudioTracks()[0];
    const producer = audioProducerRef.current;

    if (!audioTrack || !producer) return;

    if (audioTrack.enabled) {
      audioTrack.enabled = false;
      producer.pause();
      setIsMicEnabled(false);
      console.log("[Media] Mic muted");
    } else {
      audioTrack.enabled = true;
      producer.resume();
      setIsMicEnabled(true);
      console.log("[Media] Mic unmuted");
    }
  }, []);

  /**
   * Toggle camera: pauses/resumes the video producer
   * and disables/enables the video track.
   * Disabled during screen sharing (handled in UI).
   */
  const toggleCam = useCallback((): void => {
    // Guard: do not toggle camera during screen sharing
    if (screenStreamRef.current) return;

    const videoTrack = streamRef.current?.getVideoTracks()[0];
    const producer = videoProducerRef.current;

    if (!videoTrack || !producer) return;

    if (videoTrack.enabled) {
      videoTrack.enabled = false;
      producer.pause();
      setIsCamEnabled(false);
      console.log("[Media] Camera off");
    } else {
      videoTrack.enabled = true;
      producer.resume();
      setIsCamEnabled(true);
      console.log("[Media] Camera on");
    }
  }, []);

  // ─── Screen Sharing ──────────────────────────────────────────

  /**
   * Stop screen sharing and restore the camera track in the producer.
   * Defined before startScreenShare so it can be referenced in the
   * screen track's `ended` event listener.
   */
  const stopScreenShare = useCallback(async (): Promise<void> => {
    const producer = videoProducerRef.current;
    const cameraTrack = cameraTrackRef.current;
    const screenStream = screenStreamRef.current;

    // Stop screen capture tracks
    if (screenStream) {
      screenStream.getTracks().forEach((t: MediaStreamTrack): void => t.stop());
      screenStreamRef.current = null;
    }

    // Restore camera track in the existing producer.
    // Wrapped in try/catch so state ALWAYS resets even if replaceTrack fails
    // (e.g. track ended, producer closed mid-flight, or browser rejected it).
    try {
      if (producer && !producer.closed && cameraTrack && cameraTrack.readyState === "live") {
        await producer.replaceTrack({ track: cameraTrack });

        // Restore the camera's previous enabled/paused state
        if (camWasEnabledRef.current) {
          cameraTrack.enabled = true;
          producer.resume();
        } else {
          cameraTrack.enabled = false;
          producer.pause();
        }
      }
    } catch (error: unknown) {
      console.error("[Media] Failed to restore camera track:", error);
    }

    // Always rebuild local stream and reset state — even if replaceTrack failed.
    // A live camera track means we can show the camera feed; otherwise the
    // video tile will naturally show the placeholder (cam disabled).
    if (cameraTrack && cameraTrack.readyState === "live") {
      rebuildLocalStream(cameraTrack);
    }

    cameraTrackRef.current = null;
    setIsScreenSharing(false);
    setIsCamEnabled(camWasEnabledRef.current);

    console.log("[Media] Screen sharing stopped, camera restored");
  }, [rebuildLocalStream]);

  /**
   * Start screen sharing:
   *  1. Capture screen via getDisplayMedia
   *  2. Save current camera track + its enabled state
   *  3. Replace video track in the existing producer
   *  4. Rebuild local stream so the video tile shows the screen
   *  5. Listen for the browser's native "Stop sharing" button
   */
  const startScreenShare = useCallback(async (): Promise<void> => {
    const producer = videoProducerRef.current;
    if (!producer || producer.closed) {
      console.warn("[Media] No video producer available for screen share");
      return;
    }

    let screenStream: MediaStream;
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
    } catch {
      // User cancelled the screen picker dialog
      console.log("[Media] Screen share cancelled by user");
      return;
    }

    const screenTrack = screenStream.getVideoTracks()[0];
    if (!screenTrack) {
      screenStream.getTracks().forEach((t: MediaStreamTrack): void => t.stop());
      return;
    }

    screenStreamRef.current = screenStream;

    // Save camera track and its enabled state before replacing
    const currentCamTrack = streamRef.current?.getVideoTracks()[0] ?? null;
    cameraTrackRef.current = currentCamTrack;
    camWasEnabledRef.current = currentCamTrack?.enabled ?? true;

    // Replace video track in the producer (no new producer needed)
    await producer.replaceTrack({ track: screenTrack });

    // Resume producer if it was paused (camera was off)
    if (producer.paused) {
      producer.resume();
    }

    // Rebuild local stream with screen track for display
    rebuildLocalStream(screenTrack);

    // Handle browser's native "Stop sharing" button
    screenTrack.addEventListener("ended", (): void => {
      void stopScreenShare();
    });

    setIsScreenSharing(true);
    console.log("[Media] Screen sharing started");
  }, [rebuildLocalStream, stopScreenShare]);

  /**
   * Toggle screen sharing on/off.
   */
  const toggleScreenShare = useCallback(async (): Promise<void> => {
    // Use ref (not state) to determine current sharing status — avoids stale closure
    if (screenStreamRef.current) {
      await stopScreenShare();
    } else {
      await startScreenShare();
    }
  }, [startScreenShare, stopScreenShare]);

  /**
   * Cleanup: close producers, stop all tracks (including screen), reset state.
   */
  const cleanup = useCallback((): void => {
    // Stop screen share if active
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t: MediaStreamTrack): void => t.stop());
      screenStreamRef.current = null;
    }
    cameraTrackRef.current = null;

    if (audioProducerRef.current && !audioProducerRef.current.closed) {
      audioProducerRef.current.close();
      audioProducerRef.current = null;
    }
    if (videoProducerRef.current && !videoProducerRef.current.closed) {
      videoProducerRef.current.close();
      videoProducerRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track: MediaStreamTrack): void => track.stop());
      streamRef.current = null;
    }

    setLocalStream(null);
    setIsProducing(false);
    setIsScreenSharing(false);
    setIsMicEnabled(true);
    setIsCamEnabled(true);

    console.log("[Media] Local media cleaned up");
  }, []);

  // Auto-cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    localStream,
    isMicEnabled,
    isCamEnabled,
    isProducing,
    isScreenSharing,
    startMedia,
    toggleMic,
    toggleCam,
    toggleScreenShare,
    cleanup,
  };
};
