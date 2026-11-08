import { CanvasEditor } from "@/documents/canvas/canvas-editor";
import type { DocumentMode } from "@/documents/document/document-editors";
import { SourceDocumentView } from "@/documents/document/source-document-view";

export function CanvasDocumentView({
  markdown,
  mode,
  onChange,
}: {
  readonly markdown: string;
  readonly mode: DocumentMode;
  readonly onChange: (markdown: string) => void;
}) {
  if (mode === "markdown") {
    return (
      <SourceDocumentView
        className="min-h-0"
        markdown={markdown}
        onChange={onChange}
      />
    );
  }
  return (
    <div
      className="flex min-h-0 flex-1 justify-center"
      data-document-layout="canvas"
    >
      <CanvasEditor markdown={markdown} onChange={onChange} />
    </div>
  );
}
