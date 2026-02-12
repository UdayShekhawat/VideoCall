import type { PeerInfo, RemotePeerStream, Message } from "../types";
import Chat from "./Chat";
import Controls from "./Controls";
import VideoGrid from "./VideoGrid";
import styles from "./MeetingPage.module.css";

interface MeetingPageProps {
  roomId: string;
  localName: string;
  peers: PeerInfo[];
  localStream: MediaStream | null;
  isMicEnabled: boolean;
  isCamEnabled: boolean;
  isProducing: boolean;
  isScreenSharing: boolean;
  remoteStreams: RemotePeerStream[];
  messages: Message[];
  onToggleMic: () => void;
  onToggleCam: () => void;
  onToggleScreenShare: () => void;
  onSendMessage: (text: string) => void;
  onLeave: () => void;
}

const MeetingPage = ({
  roomId,
  localName,
  peers,
  localStream,
  isMicEnabled,
  isCamEnabled,
  isProducing,
  isScreenSharing,
  remoteStreams,
  messages,
  onToggleMic,
  onToggleCam,
  onToggleScreenShare,
  onSendMessage,
  onLeave,
}: MeetingPageProps): React.JSX.Element => {
  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <h2 className={styles.title}>Room: {roomId}</h2>
        <span className={styles.count}>
          {peers.length + 1} participant{peers.length + 1 !== 1 ? "s" : ""}
        </span>
      </header>

      <div className={styles.body}>
        <div className={styles.main}>
          <VideoGrid
            peers={peers}
            localName={localName}
            localStream={localStream}
            isCamEnabled={isCamEnabled}
            isScreenSharing={isScreenSharing}
            remoteStreams={remoteStreams}
          />
          <Controls
            isMicEnabled={isMicEnabled}
            isCamEnabled={isCamEnabled}
            isProducing={isProducing}
            isScreenSharing={isScreenSharing}
            onToggleMic={onToggleMic}
            onToggleCam={onToggleCam}
            onToggleScreenShare={onToggleScreenShare}
            onLeave={onLeave}
          />
        </div>

        <Chat
          messages={messages}
          localName={localName}
          onSend={onSendMessage}
        />
      </div>
    </div>
  );
};

export default MeetingPage;
