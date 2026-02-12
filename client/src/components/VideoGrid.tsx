import { useCallback, useEffect, useRef } from "react";

import type { PeerInfo, RemotePeerStream } from "../types";
import styles from "./VideoGrid.module.css";

// --------------- Remote Video Tile ---------------

interface RemoteVideoProps {
  stream: MediaStream;
  peerName: string;
}

const RemoteVideo = ({ stream, peerName }: RemoteVideoProps): React.JSX.Element => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className={styles.tile}>
      <video
        ref={videoRef}
        className={styles.remoteVideo}
        autoPlay
        playsInline
      />
      <span className={styles.name}>{peerName}</span>
    </div>
  );
};

// --------------- Video Grid ---------------

interface VideoGridProps {
  peers: PeerInfo[];
  localName: string;
  localStream: MediaStream | null;
  isCamEnabled: boolean;
  isScreenSharing: boolean;
  remoteStreams: RemotePeerStream[];
}

const VideoGrid = ({
  peers,
  localName,
  localStream,
  isCamEnabled,
  isScreenSharing,
  remoteStreams,
}: VideoGridProps): React.JSX.Element => {
  /**
   * Ref callback: sets srcObject every time the <video> element mounts
   * or when localStream changes. This is more reliable than useEffect
   * when the element is conditionally rendered (cam off → screen share on).
   */
  const setLocalVideoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      if (el && localStream) {
        el.srcObject = localStream;
      }
    },
    [localStream],
  );

  const showLocalVideo = localStream && (isCamEnabled || isScreenSharing);
  const totalParticipants = peers.length + 1;
  const columns = totalParticipants <= 1 ? 1 : totalParticipants <= 4 ? 2 : 3;

  return (
    <div
      className={styles.grid}
      style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}
    >
      {/* Local participant */}
      <div className={`${styles.tile} ${styles.local}`}>
        {showLocalVideo ? (
          <video
            ref={setLocalVideoRef}
            className={isScreenSharing ? styles.remoteVideo : styles.video}
            autoPlay
            playsInline
            muted
          />
        ) : (
          <div className={styles.placeholder}>
            <span className={styles.initial}>{localName.charAt(0).toUpperCase()}</span>
          </div>
        )}
        {isScreenSharing && (
          <span className={styles.badge}>Screen</span>
        )}
        <span className={styles.name}>{localName} (You)</span>
      </div>

      {/* Remote participants */}
      {peers.map((peer) => {
        const remote = remoteStreams.find((rs) => rs.socketId === peer.socketId);

        return remote ? (
          <RemoteVideo
            key={peer.socketId}
            stream={remote.stream}
            peerName={peer.name}
          />
        ) : (
          <div key={peer.socketId} className={styles.tile}>
            <div className={styles.placeholder}>
              <span className={styles.initial}>
                {peer.name.charAt(0).toUpperCase()}
              </span>
            </div>
            <span className={styles.name}>{peer.name}</span>
          </div>
        );
      })}
    </div>
  );
};

export default VideoGrid;
