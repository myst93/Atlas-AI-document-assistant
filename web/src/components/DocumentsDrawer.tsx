import { BookOpen, Check, FileText, ShieldCheck, Upload, X } from "lucide-react";

import { formatBytes } from "../lib/helpers";
import type { DocumentInfo } from "../types";

type DocumentsDrawerProps = {
  documents: DocumentInfo[];
  indexedChunks: number;
  uploading: boolean;
  onClose: () => void;
  onUpload: () => void;
};

export function DocumentsDrawer({
  documents,
  indexedChunks,
  uploading,
  onClose,
  onUpload,
}: DocumentsDrawerProps) {
  return (
    <div
      className="drawer-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside className="documents-drawer">
        <div className="drawer-header">
          <div><div className="drawer-kicker">KNOWLEDGE BASE</div><h2>Your documents</h2></div>
          <button className="icon-button" aria-label="Close documents" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="index-summary">
          <span className="index-summary-icon"><BookOpen size={17} /></span>
          <div>
            <strong>{indexedChunks.toLocaleString()} passages indexed</strong>
            <span>Powered by your local FAISS index</span>
          </div>
          <Check size={16} className="index-check" />
        </div>
        <button className="drawer-upload" onClick={onUpload} disabled={uploading}>
          <Upload size={16} /> {uploading ? "Processing documents..." : "Upload documents"}
        </button>
        <p className="upload-note">PDF, TXT, Markdown or CSV · Up to 15 MB each</p>
        <div className="drawer-section-title">
          <span>LIBRARY</span><span>{documents.length} FILES</span>
        </div>
        <div className="document-list">
          {documents.length === 0 ? (
            <div className="document-empty">
              No documents yet. Upload a file to add it to your knowledge base.
            </div>
          ) : documents.map((document) => (
            <div className="document-row" key={document.path}>
              <span className={`document-file-icon file-${document.extension}`}>
                <FileText size={17} />
              </span>
              <span className="document-meta">
                <strong title={document.name}>{document.name}</strong>
                <span>{document.extension.toUpperCase()} · {formatBytes(document.size)}</span>
              </span>
              {document.uploaded && <span className="added-badge">ADDED</span>}
            </div>
          ))}
        </div>
        <div className="drawer-footer"><ShieldCheck size={15} /> Documents stay in your local project.</div>
      </aside>
    </div>
  );
}
