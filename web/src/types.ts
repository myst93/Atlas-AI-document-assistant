export type Source = {
  title: string;
  page: number | null;
  excerpt: string;
  distance: number;
  bm25_rank?: number | null;
  faiss_rank?: number | null;
  rrf_rank?: number | null;
  rrf_score?: number | null;
  rerank_score?: number | null;
};

export type Message = {
  traceId?: string;
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  created_at?: string;
};

export type Conversation = {
  id: string;
  title: string;
  updated_at: string;
  message_count: number;
};

export type DocumentInfo = {
  name: string;
  path: string;
  size: number;
  extension: string;
  uploaded: boolean;
};
