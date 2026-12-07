import { Upload } from "lucide-react";

export function DropOverlay() {
  return (
    <div className="drop-overlay">
      <div className="drop-card">
        <Upload size={28} />
        <strong>Drop documents to add them</strong>
        <span>PDF, TXT, Markdown or CSV</span>
      </div>
    </div>
  );
}
