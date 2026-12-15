import { TraceCheck } from "./TraceCheck";
import type { RefObject } from "react";
import { BookOpen, ChevronDown, FileText, Sparkles } from "lucide-react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

import type { Message } from "../types";

type MessageListProps = {
  messages: Message[];
  streaming: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
};

export function MessageList({ messages, streaming, scrollRef }: MessageListProps) {
  return (
    <div className="chat-scroll" ref={scrollRef}>
      <div className="chat-content">
        <section className="message-list" aria-live="polite">
          {messages.map((message) => (
            <article className={`message-row ${message.role}`} key={message.id}>
              {message.role === "assistant" ? (
                <div className="assistant-avatar">
                  <Sparkles size={15} />
                </div>
              ) : (
                <div className="user-avatar">Y</div>
              )}
              <div className="message-body">
                <div className="message-byline">
                  <strong>{message.role === "assistant" ? "Atlas" : "You"}</strong>
                  {message.role === "assistant" && <span className="answer-label">AI ASSISTANT</span>}
                </div>
                {message.content ? (
                  <div className="markdown-body">
                    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                      {message.content}
                    </ReactMarkdown>
                  </div>
                ) : streaming && message.role === "assistant" ? (
                  <div className="thinking">
                    <span />
                    <span />
                    <span />
                    <em>Thinking through your question</em>
                  </div>
                ) : null}
                {message.traceId && <TraceCheck key={message.traceId} id={message.traceId} />}
                {message.role === "assistant" && message.sources.length > 0 && (
                  <div className="source-list">
                    <div className="source-heading">
                      <BookOpen size={13} /> SOURCES <span>{message.sources.length}</span>
                    </div>
                    {message.sources.map((source, index) => (
                      <details className="source-card" key={`${source.title}-${index}`}>
                        <summary>
                          <span className="source-file-icon">
                            <FileText size={14} />
                          </span>
                          <span className="source-title">
                            {source.title}
                            {source.page ? <small> · Page {source.page}</small> : null}
                          </span>
                          <ChevronDown size={14} className="source-chevron" />
                        </summary>
                        <p>{source.excerpt || "This source is part of your indexed knowledge base."}</p>
                        {source.rrf_rank != null && (
                          <div className="rank-line">
                            BM25 {source.bm25_rank ?? "—"} · FAISS {source.faiss_rank ?? "—"} · Fusion #
                            {source.rrf_rank} → Final #{index + 1}
                            {source.rerank_score != null &&
                              ` · Cross-encoder ${source.rerank_score.toFixed(3)}`}
                          </div>
                        )}
                      </details>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
          {streaming && messages[messages.length - 1]?.content && (
            <div className="streaming-indicator">
              <span /> Atlas is writing
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
