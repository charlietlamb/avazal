import { cn } from "@avazal/ui/lib/utils";
import { MilkdownProvider } from "@milkdown/react";
import { useState } from "react";
import { DOCUMENT_PROSE } from "@/documents/document-prose";
import { DocumentReader } from "@/documents/document-reader";
import { richEditingIssue } from "@/documents/markdown-profile";
import { RichEditor } from "@/documents/rich-editor-surface";
import "@/documents/documents.css";
export function RichDocumentEditor({
  value,
  onChange,
  omitTitle,
}: {
  readonly omitTitle?: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const [issue] = useState(() => richEditingIssue(value));
  if (issue !== null) {
    return (
      <>
        <p className="mb-5 text-ink-muted text-xs" role="status">
          {issue}
        </p>
        <DocumentReader markdown={value} omitTitle={omitTitle} />
      </>
    );
  }
  return (
    <div className={cn(DOCUMENT_PROSE, "document-editor")}>
      <MilkdownProvider>
        <RichEditor onChange={onChange} value={value} />
      </MilkdownProvider>
    </div>
  );
}
