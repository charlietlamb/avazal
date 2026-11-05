import { Suspense } from "react";
import {
  type DocumentMode,
  richDocumentEditor,
} from "@/documents/document-editors";
import { DocumentReader } from "@/documents/document-reader";
import { SourceDocumentView } from "@/documents/source-document-view";

export function FileDocumentView({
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
        className="min-h-0 flex-1 overflow-auto"
        markdown={markdown}
        onChange={onChange}
      />
    );
  }
  const RichDocumentEditor = richDocumentEditor();
  return (
    <div
      className="flex min-h-0 flex-1 justify-center overflow-y-auto [scrollbar-gutter:stable_both-edges]"
      data-document-layout="file"
    >
      <div className="document-edit-frame flex w-full min-w-0 max-w-full flex-col">
        <Suspense fallback={<DocumentReader markdown={markdown} />}>
          <RichDocumentEditor onChange={onChange} value={markdown} />
        </Suspense>
      </div>
    </div>
  );
}
