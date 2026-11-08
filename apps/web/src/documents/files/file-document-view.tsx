import { Suspense } from "react";
import {
  type DocumentMode,
  useRichDocumentEditor,
} from "@/documents/document/document-editors";
import { DocumentReader } from "@/documents/document/document-reader";
import { SourceDocumentView } from "@/documents/document/source-document-view";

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
  return (
    <div
      className="flex min-h-0 flex-1 justify-center overflow-y-auto [scrollbar-gutter:stable_both-edges]"
      data-document-layout="file"
    >
      <div className="document-edit-frame flex w-full min-w-0 max-w-full flex-col">
        <FileRichEditor markdown={markdown} onChange={onChange} />
      </div>
    </div>
  );
}

function FileRichEditor({
  markdown,
  onChange,
}: {
  readonly markdown: string;
  readonly onChange: (markdown: string) => void;
}) {
  const RichDocumentEditor = useRichDocumentEditor();
  return (
    <Suspense fallback={<DocumentReader markdown={markdown} />}>
      <RichDocumentEditor onChange={onChange} value={markdown} />
    </Suspense>
  );
}
