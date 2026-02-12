import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";

import type { Message } from "../types";
import styles from "./Chat.module.css";

interface ChatProps {
  messages: Message[];
  localName: string;
  onSend: (text: string) => void;
}

/**
 * Formats a timestamp (ms) into a short HH:MM string.
 */
const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const Chat = ({ messages, localName, onSend }: ChatProps): React.JSX.Element => {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom whenever messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    if (!input.trim()) return;
    onSend(input);
    setInput("");
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>Chat</div>

      <div className={styles.messages}>
        {messages.length === 0 && (
          <p className={styles.empty}>No messages yet</p>
        )}

        {messages.map((msg, idx) => {
          const isOwn = msg.sender === localName;

          return (
            <div
              key={`${msg.timestamp}-${idx}`}
              className={`${styles.bubble} ${isOwn ? styles.own : styles.other}`}
            >
              {!isOwn && <span className={styles.sender}>{msg.sender}</span>}
              <span className={styles.text}>{msg.text}</span>
              <span className={styles.time}>{formatTime(msg.timestamp)}</span>
            </div>
          );
        })}

        {/* Invisible anchor for auto-scroll */}
        <div ref={messagesEndRef} />
      </div>

      <form className={styles.form} onSubmit={handleSubmit}>
        <input
          className={styles.input}
          type="text"
          placeholder="Type a message..."
          value={input}
          onChange={(e: ChangeEvent<HTMLInputElement>): void => setInput(e.target.value)}
          autoComplete="off"
        />
        <button
          className={styles.sendButton}
          type="submit"
          disabled={!input.trim()}
          title="Send"
        >
          Send
        </button>
      </form>
    </div>
  );
};

export default Chat;
