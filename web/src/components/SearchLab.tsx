import { TraceCheck } from "./TraceCheck";
import { Evaluation } from "./Evaluation";
import { useEffect, useState } from "react";
import { ArrowRight, FileText, Search, Network, Layers, ListOrdered, ScanText } from "lucide-react";
import { api } from "../lib/api";
import type { Source } from "../types";

type Health = {
  llm_configured: boolean;
  reranking: boolean;
  custom_reranker: boolean;
  tracing: "off" | "missing_key" | "configured";
};
type Run = { trace_id?: string;  candidates: Source[]; elapsed_ms: number; query: string; limit: number };
const stages = [
  { label: "BM25", icon: ScanText, description: "Keyword matches" },
  { label: "FAISS", icon: Network, description: "Semantic matches" },
  { label: "RRF", icon: Layers, description: "Combined ranks" },
  { label: "Final", icon: ListOrdered, description: "Cross-encoder" },
];

export function SearchLab({
  initialQuery,
  count,
  onAsk,
}: {
  initialQuery: string;
  count: number;
  onAsk: (query: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [limit, setLimit] = useState(5);
  const [run, setRun] = useState<Run>();
  const [stage, setStage] = useState(3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [health, setHealth] = useState<Health>();
  useEffect(() => {
    void api<Health>("/api/health")
      .then(setHealth)
      .catch(() => setHealth(undefined));
  }, []);

  async function search() {
    if (busy || !query.trim()) return;
    setBusy(true);
    setError("");
    setRun(undefined);
    try {
      const result = await api<Run>("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: query.trim(), top_k: limit }),
      });
      setRun({ ...result, query: query.trim(), limit });
      setStage(3);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  }

  const rows = (run?.candidates ?? [])
    .map((source, i) => ({
      source,
      ranks: [source.bm25_rank, source.faiss_rank, source.rrf_rank, i + 1],
    }))
    .filter((row) => row.ranks[stage] != null)
    .sort((a, b) => Number(a.ranks[stage]) - Number(b.ranks[stage]))
    .slice(0, run?.limit);
  const reranked = run?.candidates.some((hit) => hit.rerank_score != null);
  return (
    <div className="lab-scroll">
      <section className="lab">
        <div className="lab-kicker">ATLAS / RETRIEVAL</div>
        <h1>Search lab</h1>
        <p>Compare how each stage ranks the same passages. No answer is generated.</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void search();
          }}
        >
          <Search size={19} />
          <input
            aria-label="Search indexed documents"
            placeholder="Search your documents…"
            value={query}
            maxLength={20000}
            onChange={(event) => setQuery(event.target.value)}
            disabled={busy}
          />
          <select
            aria-label="Results per stage"
            value={limit}
            disabled={busy}
            onChange={(event) => setLimit(Number(event.target.value))}
          >
            {[3, 5, 10].map((n) => (
              <option key={n} value={n}>
                Top {n}
              </option>
            ))}
          </select>
          <button disabled={busy || !query.trim()}>{busy ? "Searching…" : "Run search"}</button>
        </form>
        <div className="lab-meta">
          <span>{count?.toLocaleString() ?? "—"} indexed chunks</span>
          {health && (
            <>
              <span>Chat {health.llm_configured ? "configured" : "needs Groq key"}</span>
              <span>
                Reranker {health.reranking ? (health.custom_reranker ? "· custom" : "· MiniLM") : "off"}
              </span>
              <span>LangSmith {health.tracing === "missing_key" ? "needs API key" : health.tracing ?? "unknown"}</span>
            </>
          )}
        </div>
        <Evaluation />
        <div className="lab-stages" role="group" aria-label="Ranking stage">
          {stages.map(({ label, icon: Icon, description }, i) => (
            <button key={label} aria-pressed={stage === i} onClick={() => setStage(i)}>
              <Icon size={18} />
              <strong>{label}</strong>
              <small>
                {i === 3 && (run ? !reranked : health?.reranking === false)
                  ? "Fusion order"
                  : description}
              </small>
            </button>
          ))}
        </div>
        {busy && (
          <p role="status">Running LangGraph retrieval. The first search may need to download models.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!run && !error && !busy && (
          <div className="lab-guide">
            <strong>
              {
                [
                  "BM25 · Keyword search",
                  "FAISS · Semantic search",
                  "RRF · Reciprocal rank fusion",
                  "Final · Passage selection",
                ][stage]
              }
            </strong>
            <p>
              {
                [
                  "Find exact terms such as product codes or names. Rare terms carry more weight.",
                  "Compare the question and passage embeddings. A smaller squared distance means they are closer.",
                  "Each matching list adds 1 / (60 + rank) to a passage’s score. Higher totals rank first.",
                  "When enabled, the cross-encoder reads each question and passage together. Compare final positions with fusion ranks.",
                ][stage]
              }
            </p>
          </div>
        )}
        {run && (
          <>
            <div className="lab-summary">
              <div>
                <strong>“{run.query}”</strong>
                <p role="status">
                  {run.candidates.length} candidates · {run.elapsed_ms.toLocaleString()} ms · LangGraph
                </p>
              </div>
              <button onClick={() => onAsk(run.query)}>
                Use in chat <ArrowRight size={15} />
              </button>
            </div>
            {run.trace_id && <TraceCheck key={run.trace_id} id={run.trace_id} />}
            <p className="lab-hint">
              Ranks within the fused candidate pool. A dash means no match in that list. Scores are not
              probabilities.
            </p>
            {!rows.length && <p>No matches at this stage. Try another stage or upload a document.</p>}
            {rows.map(({ source: s, ranks }) => (
              <article key={s.rrf_rank} className="lab-hit">
                <header>
                  <b>#{ranks[stage]}</b>
                  <FileText size={16} />
                  <strong>
                    {s.title}
                    {s.page ? " · p. " + s.page : ""}
                  </strong>
                </header>
                <p>{s.excerpt}</p>
                <footer>
                  {stages.map(({ label }, i) => (
                    <span key={label} className={stage === i ? "selected" : ""}>
                      {label} {ranks[i] ? "#" + ranks[i] : "—"}
                    </span>
                  ))}
                </footer>
                <small>
                  L2² {s.distance.toFixed(3)} · RRF {s.rrf_score?.toFixed(5)}
                  {s.rerank_score != null && " · Cross-encoder " + s.rerank_score.toFixed(3)}
                </small>
              </article>
            ))}
          </>
        )}
      </section>
    </div>
  );
}
