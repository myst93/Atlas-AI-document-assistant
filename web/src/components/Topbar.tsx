import { BookOpen, Menu, ShieldCheck } from "lucide-react";

type TopbarProps = {
  title: string;
  onOpenSidebar: () => void;
  onOpenDocuments: () => void;
};

export function Topbar({ title, onOpenSidebar, onOpenDocuments }: TopbarProps) {
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={onOpenSidebar}>
        <Menu size={19} />
      </button>
      <div className="breadcrumb">
        <span>Workspace</span><span className="breadcrumb-slash">/</span>
        <strong>{title}</strong>
      </div>
      <div className="topbar-actions">
        <div className="secure-pill"><ShieldCheck size={14} /><span>Private workspace</span></div>
        <button className="documents-button" onClick={onOpenDocuments}>
          <BookOpen size={15} /> <span>Documents</span>
        </button>
      </div>
    </header>
  );
}
