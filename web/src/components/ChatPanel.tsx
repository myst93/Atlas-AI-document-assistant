import type { RefObject } from "react";

import type { Message } from "../types";
import { MessageList } from "./MessageList";
import { WelcomeScreen } from "./WelcomeScreen";

type ChatPanelProps = {
  messages: Message[];
  loading: boolean;
  streaming: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  onChoosePrompt: (prompt: string) => void;
};

export function ChatPanel({
  messages,
  loading,
  streaming,
  scrollRef,
  onChoosePrompt,
}: ChatPanelProps) {
  if (loading) {
    return (
      <div className="chat-scroll" ref={scrollRef}>
        <div className="chat-content">
          <div className="loading-state"><div className="loader" /> Loading conversation…</div>
        </div>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="chat-scroll" ref={scrollRef}>
        <div className="chat-content">
          <WelcomeScreen onChoosePrompt={onChoosePrompt} />
        </div>
      </div>
    );
  }

  return <MessageList messages={messages} streaming={streaming} scrollRef={scrollRef} />;
}
