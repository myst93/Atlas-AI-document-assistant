import { useState } from "react";
import { Activity } from "lucide-react";
import { api } from "../lib/api";

const messages = {
  idle: "",
  checking: "Checking LangSmith…",
  verified: "Trace received",
  pending: "Not visible yet. Retry shortly or check the project and sampling settings.",
  auth_error: "Check the API key and workspace permissions.",
  expired: "Run a new search or chat turn to verify.",
  unavailable: "Cannot verify. Check the backend and LangSmith endpoint.",
};
type Status = keyof typeof messages;

export function TraceCheck({ id }: { id: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [url, setUrl] = useState<string>();
  async function check() {
    setStatus("checking");
    try {
      const result = await api<{ status: Status; url?: string }>(
        `/api/traces/${encodeURIComponent(id)}`,
        { cache: "no-store" },
      );
      setStatus(result.status);
      setUrl(result.url);
    } catch {
      setStatus("unavailable");
    }
  }
  return (
    <div className="trace-check">
      <Activity size={15} aria-hidden="true" />
      {status !== "verified" && (
        <button type="button" onClick={check} disabled={status === "checking"}>
          Verify trace
        </button>
      )}
      <span role="status">{messages[status]}</span>
      {status === "verified" && url && (
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open in LangSmith ↗
        </a>
      )}
      <details>
        <summary>Run ID</summary>
        <code>{id}</code>
      </details>
    </div>
  );
}
