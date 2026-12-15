import { BookOpen, Menu, FlaskConical, MessagesSquare } from "lucide-react";

type TopbarProps = {
  title: string;
  lab: boolean;
  onToggle: () => void;
  onOpenSidebar: () => void;
  onOpenDocuments: () => void;
};

export function Topbar({ title, lab, onToggle, onOpenSidebar, onOpenDocuments }: TopbarProps) {
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={onOpenSidebar}>
        <Menu size={19} />
      </button>
      <div className="breadcrumb">
        <span>Workspace</span>
        <span className="breadcrumb-slash">/</span>
        <strong>{title}</strong>
      </div>
      <div className="topbar-actions">
        <button className="lab-toggle" onClick={onToggle}>
          {lab ? <MessagesSquare size={16} /> : <FlaskConical size={16} />}
          {lab ? "Back to chat" : "Search lab"}
        </button>
        <button aria-label="Documents" className="documents-button" onClick={onOpenDocuments}>
          <BookOpen size={15} /> <span>Documents</span>
        </button>
      </div>
    </header>
  );
}
