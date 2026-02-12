import styles from "./Controls.module.css";

interface ControlsProps {
  isMicEnabled: boolean;
  isCamEnabled: boolean;
  isProducing: boolean;
  isScreenSharing: boolean;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleScreenShare: () => void;
  onLeave: () => void;
}

const Controls = ({
  isMicEnabled,
  isCamEnabled,
  isProducing,
  isScreenSharing,
  onToggleMic,
  onToggleCam,
  onToggleScreenShare,
  onLeave,
}: ControlsProps): React.JSX.Element => {
  return (
    <div className={styles.bar}>
      <button
        className={`${styles.button} ${!isMicEnabled ? styles.off : ""}`}
        onClick={onToggleMic}
        disabled={!isProducing}
        title={isMicEnabled ? "Mute Mic" : "Unmute Mic"}
      >
        {isMicEnabled ? "Mic On" : "Mic Off"}
      </button>
      <button
        className={`${styles.button} ${!isCamEnabled ? styles.off : ""}`}
        onClick={onToggleCam}
        disabled={!isProducing || isScreenSharing}
        title={isCamEnabled ? "Turn Off Camera" : "Turn On Camera"}
      >
        {isCamEnabled ? "Cam On" : "Cam Off"}
      </button>
      <button
        className={`${styles.button} ${isScreenSharing ? styles.active : ""}`}
        onClick={onToggleScreenShare}
        disabled={!isProducing}
        title={isScreenSharing ? "Stop Sharing" : "Share Screen"}
      >
        {isScreenSharing ? "Stop Sharing" : "Share Screen"}
      </button>
      <button
        className={`${styles.button} ${styles.leave}`}
        onClick={onLeave}
        title="Leave Room"
      >
        Leave
      </button>
    </div>
  );
};

export default Controls;
