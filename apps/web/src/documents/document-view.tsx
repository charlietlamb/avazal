import { cn } from "@avazal/ui/lib/utils";
import { lazy, Suspense } from "react";
import { DocumentReader } from "@/documents/document-reader";

const loadSourceEditor = () => import("@/documents/markdown-source-editor");
const loadRichEditor = () => import("@/documents/rich-document-editor");

if (typeof window !== "undefined") {
  Promise.all([loadRichEditor(), loadSourceEditor()]).catch(() => undefined);
}

const MarkdownSourceEditor = lazy(() =>
  loadSourceEditor().then((module) => ({
    default: module.MarkdownSourceEditor,
  }))
);
const RichDocumentEditor = lazy(() =>
  loadRichEditor().then((module) => ({
    default: module.RichDocumentEditor,
  }))
);
export type DocumentMode = "edit" | "markdown";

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
        className={cn("min-h-0", layout === "file" && "flex-1 overflow-auto")}
      >
        <Suspense fallback={null}>
          <MarkdownSourceEditor onChange={onChange} value={markdown} />
        </Suspense>
      </div>
    );
  }
  const omitTitle = layout === "canvas" ? title : undefined;
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 justify-center",
        layout === "file"
          ? "overflow-y-auto [scrollbar-gutter:stable_both-edges]"
          : "pt-2"
      )}
      data-document-layout={layout}
    >
      <div className="document-edit-frame flex w-full min-w-0 max-w-full flex-col">
        <Suspense
          fallback={
            <DocumentReader markdown={markdown} omitTitle={omitTitle} />
          }
        >
          <RichDocumentEditor
            omitTitle={omitTitle}
            onChange={onChange}
            value={markdown}
          />
        </Suspense>
      </div>
    </div>
  );
}
