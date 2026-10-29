import { cn } from "@avazal/ui/lib/utils";
import { lazy, Suspense } from "react";
import { DocumentReader } from "@/documents/document-reader";
import { richEditingIssue } from "@/documents/markdown-profile";

const MarkdownSourceEditor = lazy(() =>
  import("@/documents/markdown-source-editor").then((module) => ({
    default: module.MarkdownSourceEditor,
  }))
);
const RichDocumentEditor = lazy(() =>
  import("@/documents/rich-document-editor").then((module) => ({
    default: module.RichDocumentEditor,
  }))
);
export type DocumentMode = "read" | "edit" | "markdown";

export function DocumentView({
  markdown,
  mode,
  onChange,
  layout = "file",
  title,
}: {
  readonly title?: string;
  readonly layout?: "file" | "canvas";
  readonly markdown: string;
  readonly mode: DocumentMode;
  readonly onChange: (markdown: string) => void;
}) {
  const issue = mode === "edit" ? richEditingIssue(markdown) : null;
  if (mode === "markdown") {
    return (
      <div className="min-h-0 flex-1 overflow-auto px-4">
        <Suspense
          fallback={<p className="p-4 text-ink-muted">Opening editor…</p>}
        >
          <MarkdownSourceEditor onChange={onChange} value={markdown} />
        </Suspense>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 justify-center overflow-y-auto px-6 [scrollbar-gutter:stable]",
        layout === "file" ? "py-10" : "py-5"
      )}
      data-document-layout={layout}
    >
      <div className="w-170 min-w-0 max-w-full">
        {issue === null ? null : (
          <p className="mb-5 text-ink-muted text-xs" role="status">
            {issue}
          </p>
        )}
        {mode === "edit" && issue === null ? (
          <Suspense
            fallback={
              <DocumentReader
                markdown={markdown}
                omitTitle={layout === "canvas" ? title : undefined}
              />
            }
          >
            <RichDocumentEditor onChange={onChange} value={markdown} />
          </Suspense>
        ) : (
          <DocumentReader
            markdown={markdown}
            omitTitle={layout === "canvas" ? title : undefined}
          />
        )}
      </div>
    </div>
  );
}
