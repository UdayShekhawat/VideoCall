import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";

import { useSocket } from "./hooks/useSocket";
import { useRoom } from "./hooks/useRoom";
import { useMediasoup } from "./hooks/useMediasoup";
import { useLocalMedia } from "./hooks/useLocalMedia";
import { useRemoteStreams } from "./hooks/useRemoteStreams";
import { useChat } from "./hooks/useChat";
import MeetingPage from "./components/MeetingPage";
import styles from "./App.module.css";

const App = (): React.JSX.Element => {
  const { socket, isConnected } = useSocket();
  const {
    roomId,
    peers,
    existingProducers,
    isInRoom,
    createRoom,
    joinRoom,
    leaveRoom,
    error,
  } = useRoom(socket);
  const {
    device,
    sendTransport,
    recvTransport,
    setupDevice,
    cleanup: cleanupMediasoup,
  } = useMediasoup(socket, roomId);
  const {
    localStream,
    isMicEnabled,
    isCamEnabled,
    isProducing,
    isScreenSharing,
    startMedia,
    toggleMic,
    toggleCam,
    toggleScreenShare,
    cleanup: cleanupLocalMedia,
  } = useLocalMedia(sendTransport);
  const { remoteStreams, cleanup: cleanupRemoteStreams } = useRemoteStreams(
    socket,
    roomId,
    recvTransport,
    device,
    existingProducers,
  );

  const [inputRoomId, setInputRoomId] = useState("");
  const [inputName, setInputName] = useState("");
  const [localName, setLocalName] = useState("");

  const { messages, sendMessage } = useChat(socket, roomId, localName);

  // Track whether device setup has been triggered for the current room
  const setupCalledRef = useRef(false);

  // When roomId transitions from null -> value, set up device + start producing
  useEffect(() => {
    if (!isInRoom || !roomId) {
      setupCalledRef.current = false;
      return;
    }

    if (setupCalledRef.current) return;
    setupCalledRef.current = true;

    const init = async (): Promise<void> => {
      try {
        await setupDevice();
      } catch (err) {
        console.error("[App] Failed to set up device:", err);
      }
    };

    void init();
  }, [isInRoom, roomId, setupDevice]);

  // Once sendTransport is available, start producing
  useEffect(() => {
    if (!sendTransport || isProducing) return;

    const produce = async (): Promise<void> => {
      try {
        await startMedia();
      } catch (err) {
        console.error("[App] Failed to start media:", err);
      }
    };

    void produce();
  }, [sendTransport, isProducing, startMedia]);

  const handleCreate = (e: FormEvent): void => {
    e.preventDefault();
    if (!inputRoomId.trim() || !inputName.trim()) return;
    setLocalName(inputName.trim());
    createRoom(inputRoomId.trim(), inputName.trim());
  };

  const handleJoin = (e: FormEvent): void => {
    e.preventDefault();
    if (!inputRoomId.trim() || !inputName.trim()) return;
    setLocalName(inputName.trim());
    joinRoom(inputRoomId.trim(), inputName.trim());
  };

  const handleLeave = (): void => {
    cleanupRemoteStreams();
    cleanupLocalMedia();
    cleanupMediasoup();
    leaveRoom();
    setLocalName("");
  };

  // --- Meeting view ---
  if (isInRoom && roomId) {
    return (
      <MeetingPage
        roomId={roomId}
        localName={localName}
        peers={peers}
        localStream={localStream}
        isMicEnabled={isMicEnabled}
        isCamEnabled={isCamEnabled}
        isProducing={isProducing}
        isScreenSharing={isScreenSharing}
        remoteStreams={remoteStreams}
        messages={messages}
        onToggleMic={toggleMic}
        onToggleCam={toggleCam}
        onToggleScreenShare={toggleScreenShare}
        onSendMessage={sendMessage}
        onLeave={handleLeave}
      />
    );
  }

  // --- Lobby view ---
  return (
    <div className={styles.lobby}>
      <div className={styles.card}>
        <h1 className={styles.title}>Video Call</h1>

        <div className={styles.status}>
          <span
            className={`${styles.dot} ${isConnected ? styles.online : styles.offline}`}
          />
          {isConnected ? "Connected to server" : "Connecting..."}
        </div>

        <form className={styles.form} onSubmit={handleJoin}>
          <input
            className={styles.input}
            type="text"
            placeholder="Your name"
            value={inputName}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setInputName(e.target.value)}
            required
          />
          <input
            className={styles.input}
            type="text"
            placeholder="Room ID"
            value={inputRoomId}
            onChange={(e: ChangeEvent<HTMLInputElement>): void => setInputRoomId(e.target.value)}
            required
          />

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.actions}>
            <button
              className={`${styles.button} ${styles.primary}`}
              type="submit"
              disabled={!isConnected}
            >
              Join Room
            </button>
            <button
              className={`${styles.button} ${styles.secondary}`}
              type="button"
              onClick={handleCreate}
              disabled={!isConnected}
            >
              Create Room
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default App;
