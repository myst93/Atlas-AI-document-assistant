import { SearchLab } from "./components/SearchLab";
import { useState } from "react";
import type { DragEvent } from "react";

import { ChatPanel } from "./components/ChatPanel";
import { Composer } from "./components/Composer";
import { DocumentsDrawer } from "./components/DocumentsDrawer";
import { DropOverlay } from "./components/DropOverlay";
import { Sidebar } from "./components/Sidebar";
import { Topbar } from "./components/Topbar";
import { useAtlas } from "./hooks/useAtlas";

function App() {
  const [dragging, setDragging] = useState(false);
  const [lab, setLab] = useState(false);
  const {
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
    selectConversation,
    newConversation,
    sendMessage,
    uploadFiles,
  } = useAtlas();

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length) void uploadFiles(event.dataTransfer.files);
  };

  const activeTitle = activeId
    ? (conversations.find((conversation) => conversation.id === activeId)?.title ?? "Conversation")
    : "New conversation";

  return (
    <div
      className="app-shell"
      onDragOver={handleDragOver}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        documentCount={documents.length}
        indexedChunks={indexedChunks}
        mobileOpen={mobileSidebarOpen}
        uploading={uploading}
        onClose={() => setMobileSidebarOpen(false)}
        onNewConversation={() => {
          setLab(false);
          void newConversation();
        }}
        onSelectConversation={(id) => {
          setLab(false);
          void selectConversation(id);
        }}
        onOpenDocuments={() => setDocsOpen(true)}
        onUpload={() => fileInputRef.current?.click()}
      />
      {mobileSidebarOpen && (
        <button
          className="mobile-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      <main className="main-panel">
        <Topbar
          title={lab ? "Search lab" : activeTitle}
          lab={lab}
          onToggle={() => setLab(!lab)}
          onOpenSidebar={() => setMobileSidebarOpen(true)}
          onOpenDocuments={() => setDocsOpen(true)}
        />
        {lab ? (
          <SearchLab
            initialQuery={draft}
            count={indexedChunks}
            onAsk={(query) => {
              setDraft(query);
              setLab(false);
            }}
          />
        ) : (
          <>
            <ChatPanel
              messages={messages}
              loading={loadingMessages}
              streaming={streaming}
              scrollRef={scrollRef}
              onChoosePrompt={setDraft}
            />
            <Composer
              draft={draft}
              error={error}
              streaming={streaming}
              onDraftChange={setDraft}
              onSend={() => void sendMessage()}
              onDismissError={() => setError("")}
            />
          </>
        )}
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md,.csv"
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files) void uploadFiles(event.target.files);
        }}
      />
      {docsOpen && (
        <DocumentsDrawer
          documents={documents}
          indexedChunks={indexedChunks}
          uploading={uploading}
          onClose={() => setDocsOpen(false)}
          onUpload={() => fileInputRef.current?.click()}
        />
      )}
      {dragging && <DropOverlay />}
    </div>
  );
}

export default App;
