import {
  ArrowDown,
  BookOpen,
  ChevronDown,
  MessageSquare,
  Plus,
  Sparkles,
  Upload,
  X,
} from "lucide-react";

import type { Conversation } from "../types";

type SidebarProps = {
  conversations: Conversation[];
  activeId: string | null;
  documentCount: number;
  indexedChunks: number;
  mobileOpen: boolean;
  uploading: boolean;
  onClose: () => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onOpenDocuments: () => void;
  onUpload: () => void;
};

export function Sidebar({
  conversations,
  activeId,
  documentCount,
  indexedChunks,
  mobileOpen,
  uploading,
  onClose,
  onNewConversation,
  onSelectConversation,
  onOpenDocuments,
  onUpload,
}: SidebarProps) {
  return (
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <div className="brand">
        <div className="brand-mark"><Sparkles size={18} strokeWidth={2.2} /></div>
        <div>
          <div className="brand-name">atlas<span>.</span></div>
          <div className="brand-caption">YOUR KNOWLEDGE, IN CONVERSATION</div>
        </div>
        <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <button className="new-chat-button" onClick={onNewConversation}>
        <Plus size={17} />
        <span>New conversation</span>
        <span className="shortcut">⌘ K</span>
      </button>

      <div className="sidebar-section-label"><span>YOUR CHATS</span></div>
      <div className="conversation-list">
        {conversations.length === 0 ? (
          <div className="empty-sidebar">Your conversations will appear here.</div>
        ) : conversations.map((conversation) => (
          <button
            key={conversation.id}
            className={`conversation-item ${activeId === conversation.id ? "conversation-active" : ""}`}
            onClick={() => onSelectConversation(conversation.id)}
          >
            <MessageSquare size={15} />
            <span>{conversation.title}</span>
          </button>
        ))}
      </div>

      <div className="sidebar-spacer" />
      <div className="library-card">
        <div className="library-topline">
          <span className="library-icon"><BookOpen size={16} /></span>
          <span className="library-count">{documentCount} files</span>
        </div>
        <div className="library-title">Your knowledge base</div>
        <div className="library-copy">
          {indexedChunks.toLocaleString()} searchable passages, ready when you are.
        </div>
        <button className="library-link" onClick={onOpenDocuments}>
          View documents <ArrowDown size={13} className="arrow-tilt" />
        </button>
      </div>
      <button className="upload-sidebar-button" onClick={onUpload} disabled={uploading}>
        <Upload size={15} />
        {uploading ? "Adding documents..." : "Add documents"}
      </button>
      <div className="sidebar-footer">
        <span className="avatar">A</span>
        <div className="profile-copy"><strong>AI Workspace</strong><span>Personal knowledge hub</span></div>
        <ChevronDown size={15} />
      </div>
    </aside>
  );
}
