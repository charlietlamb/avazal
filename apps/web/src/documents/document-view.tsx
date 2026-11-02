import { cn } from "@avazal/ui/lib/utils";
import { lazy, Suspense, useState } from "react";
import { CanvasSkeleton } from "@/documents/canvas-skeleton";
import { DocumentReader } from "@/documents/document-reader";
import {
  loadedRichEditor,
  loadRichEditor,
  loadSourceEditor,
} from "@/documents/editor-preload";
import { useAfter } from "@/documents/use-after";

const MarkdownSourceEditor = lazy(() =>
  loadSourceEditor().then((module) => ({
    default: module.MarkdownSourceEditor,
  }))
);
const LazyRichDocumentEditor = lazy(() =>
  loadRichEditor().then((module) => ({
    default: module.RichDocumentEditor,
  }))
);
const richDocumentEditor = () =>
  loadedRichEditor()?.RichDocumentEditor ?? LazyRichDocumentEditor;

export type DocumentMode = "edit" | "markdown";

const EDITOR_PATIENCE_MS = 3000;

function CanvasEditor({
  markdown,
  onChange,
}: {
  readonly markdown: string;
  readonly onChange: (markdown: string) => void;
}) {
  const [mounted, setReady] = useState(false);
  const ready = useAfter(EDITOR_PATIENCE_MS) || mounted;
  const RichDocumentEditor = richDocumentEditor();
  return (
    <div className="document-edit-frame relative flex w-full min-w-0 max-w-full flex-col">
      <div
        className={cn(
          "flex flex-1 flex-col",
          ready ? "opacity-100" : "pointer-events-none opacity-0"
        )}
      >
        <Suspense fallback={null}>
          <RichDocumentEditor
            onChange={onChange}
            onReady={() => setReady(true)}
            value={markdown}
          />
        </Suspense>
      </div>
      {ready ? null : (
        <div className="absolute inset-x-0 top-0">
          <CanvasSkeleton />
        </div>
      )}
    </div>
  );
}

export function DocumentView({
  markdown,
  mode,
  onChange,
  layout = "file",
}: {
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
  const RichDocumentEditor = richDocumentEditor();
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 justify-center",
        layout === "file" &&
          "overflow-y-auto [scrollbar-gutter:stable_both-edges]"
      )}
      data-document-layout={layout}
    >
      {layout === "canvas" ? (
        <CanvasEditor markdown={markdown} onChange={onChange} />
      ) : (
        <div className="document-edit-frame flex w-full min-w-0 max-w-full flex-col">
          <Suspense fallback={<DocumentReader markdown={markdown} />}>
            <RichDocumentEditor onChange={onChange} value={markdown} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
