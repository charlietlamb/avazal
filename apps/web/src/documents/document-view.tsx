import { cn } from "@avazal/ui/lib/utils";
import { lazy, Suspense } from "react";
import { DocumentReader } from "@/documents/document-reader";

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
  if (mode === "markdown") {
    return (
      <div
        className={cn(
          "min-h-0 px-4",
          layout === "file" && "flex-1 overflow-auto"
        )}
      >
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
        "flex min-h-0 justify-center",
        mode !== "edit" && "px-6",
        layout === "file"
          ? "flex-1 overflow-y-auto [scrollbar-gutter:stable]"
          : "flex-1 pt-2",
        mode !== "edit" && (layout === "file" ? "py-10" : "pb-10")
      )}
      data-document-layout={layout}
    >
      <div
        className={cn(
          "min-w-0 max-w-full",
          mode === "edit" ? "document-edit-frame flex w-full flex-col" : "w-170"
        )}
      >
        {mode === "edit" ? (
          <Suspense
            fallback={
              <DocumentReader
                markdown={markdown}
                omitTitle={layout === "canvas" ? title : undefined}
              />
            }
          >
            <RichDocumentEditor
              omitTitle={layout === "canvas" ? title : undefined}
              onChange={onChange}
              value={markdown}
            />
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
