import { Suspense } from "react";
import { MarkdownSourceEditor } from "@/documents/document/document-editors";

export function SourceDocumentView({
  className,
  markdown,
  onChange,
}: {
  readonly className: string;
  readonly markdown: string;
  readonly onChange: (markdown: string) => void;
}) {
  return (
    <div className={className}>
      <Suspense fallback={null}>
        <MarkdownSourceEditor onChange={onChange} value={markdown} />
      </Suspense>
    </div>
  );
}
