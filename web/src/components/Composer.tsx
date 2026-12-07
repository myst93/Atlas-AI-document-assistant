import type { FormEvent, KeyboardEvent } from "react";
import { ArrowUp, Sparkles, X } from "lucide-react";

type ComposerProps = {
  draft: string;
  error: string;
  streaming: boolean;
  onDraftChange: (value: string) => void;
  onSend: () => void;
  onDismissError: () => void;
};

export function Composer({
  draft,
  error,
  streaming,
  onDraftChange,
  onSend,
  onDismissError,
}: ComposerProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSend();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  };

  return (
    <div className="composer-wrap">
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button aria-label="Dismiss error" onClick={onDismissError}><X size={14} /></button>
        </div>
      )}
      <form className="composer" onSubmit={handleSubmit}>
        <textarea
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question about your documents..."
          rows={1}
          aria-label="Message"
          disabled={streaming}
        />
        <div className="composer-bottom">
          <div className="composer-hint">
            <Sparkles size={13} /><span>Answers are grounded in your documents</span>
          </div>
          <button
            type="submit"
            className={`send-button ${draft.trim() && !streaming ? "send-ready" : ""}`}
            disabled={!draft.trim() || streaming}
            aria-label="Send message"
          >
            {streaming ? <span className="send-spinner" /> : <ArrowUp size={17} />}
          </button>
        </div>
      </form>
      <div className="disclaimer">
        Atlas can make mistakes. Verify important information with the source documents.
      </div>
    </div>
  );
}
