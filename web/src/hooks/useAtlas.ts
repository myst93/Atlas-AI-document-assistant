import { useCallback, useEffect, useRef, useState } from "react";

import { api, apiUrl } from "../lib/api";
import { createLocalId } from "../lib/helpers";
import type { Conversation, DocumentInfo, Message, Source } from "../types";

export function useAtlas() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [documents, setDocuments] = useState<DocumentInfo[]>([]);
  const [indexedChunks, setIndexedChunks] = useState(0);
  const [draft, setDraft] = useState("");
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [docsOpen, setDocsOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations(await api<Conversation[]>("/api/conversations"));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load chats.");
    }
  }, []);

  const refreshDocuments = useCallback(async () => {
    try {
      const response = await api<{ documents: DocumentInfo[]; indexed_chunks: number }>(
        "/api/documents",
      );
      setDocuments(response.documents);
      setIndexedChunks(response.indexed_chunks);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load documents.");
    }
  }, []);

  useEffect(() => {
    void refreshConversations();
    void refreshDocuments();
  }, [refreshConversations, refreshDocuments]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  const selectConversation = async (conversationId: string) => {
    setActiveId(conversationId);
    setMobileSidebarOpen(false);
    setLoadingMessages(true);
    setError("");
    try {
      setMessages(await api<Message[]>(`/api/conversations/${conversationId}/messages`));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load this chat.");
    } finally {
      setLoadingMessages(false);
    }
  };

  const newConversation = async () => {
    setError("");
    try {
      const conversation = await api<Conversation>("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      setConversations((current) => [conversation, ...current]);
      setActiveId(conversation.id);
      setMessages([]);
      setDraft("");
      setMobileSidebarOpen(false);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not start a new chat.");
    }
  };

  const sendMessage = async () => {
    const content = draft.trim();
    if (!content || streaming) return;

    setError("");
    setDraft("");
    setStreaming(true);
    let conversationId = activeId;
    const userMessage: Message = {
      id: createLocalId(),
      role: "user",
      content,
      sources: [],
    };
    const assistantId = createLocalId();

    try {
      if (!conversationId) {
        const conversation = await api<Conversation>("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        conversationId = conversation.id;
        setActiveId(conversation.id);
        setConversations((current) => [conversation, ...current]);
      }

      setMessages((current) => [
        ...current,
        userMessage,
        { id: assistantId, role: "assistant", content: "", sources: [] },
      ]);
      const response = await fetch(
        apiUrl(`/api/conversations/${conversationId}/messages`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, top_k: 5 }),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.detail ?? `Request failed (${response.status})`);
      }
      if (!response.body) throw new Error("The server did not start a response stream.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError = "";
      const processEvent = (eventText: string) => {
        const lines = eventText.split("\n");
        const eventName = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
        const payload = lines
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trim())
          .join("\n");
        if (!eventName || !payload) return;
        if (eventName === "trace") {
          const traceId = JSON.parse(payload) as string;
          setMessages(current => current.map(m => m.id === assistantId ? {...m, traceId} : m));
        } else if (eventName === "sources") {
          const sources = JSON.parse(payload) as Source[];
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId ? { ...message, sources } : message,
            ),
          );
        } else if (eventName === "token") {
          const token = JSON.parse(payload) as string;
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + token }
                : message,
            ),
          );
        } else if (eventName === "error") {
          streamError = (JSON.parse(payload) as { detail: string }).detail;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";
        events.forEach(processEvent);
        if (done) break;
      }
      if (buffer.trim()) processEvent(buffer);
      if (streamError) throw new Error(streamError);
      await refreshConversations();
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Something went wrong.";
      setError(message);
      if (conversationId) {
        try {
          setMessages(await api<Message[]>(`/api/conversations/${conversationId}/messages`));
          await refreshConversations();
        } catch (historyError) {
          setError(
            `${message} ${
              historyError instanceof Error
                ? `Conversation reload failed: ${historyError.message}`
                : "Conversation reload failed."
            }`,
          );
          setMessages((current) =>
            current.filter((item) => item.id !== userMessage.id && item.id !== assistantId),
          );
        }
      } else {
        setMessages((current) =>
          current.filter((item) => item.id !== userMessage.id && item.id !== assistantId),
        );
      }
      setDraft(content);
    } finally {
      setStreaming(false);
    }
  };

  const uploadFiles = async (files: FileList | File[]) => {
    if (!files.length) return;
    setUploading(true);
    setError("");
    for (const file of Array.from(files)) {
      const formData = new FormData();
      formData.append("file", file);
      try {
        await api<{ name: string; chunks_added: number }>("/api/documents/upload", {
          method: "POST",
          body: formData,
        });
      } catch (requestError) {
        setError(
          `${file.name}: ${requestError instanceof Error ? requestError.message : "Upload failed."}`,
        );
        break;
      }
    }
    await refreshDocuments();
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return {
    conversations,
    activeId,
    messages,
    documents,
    indexedChunks,
    draft,
    setDraft,
    loadingMessages,
    streaming,
    uploading,
    error,
    setError,
    docsOpen,
    setDocsOpen,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    scrollRef,
    fileInputRef,
    refreshDocuments,
    selectConversation,
    newConversation,
    sendMessage,
    uploadFiles,
  };
}
