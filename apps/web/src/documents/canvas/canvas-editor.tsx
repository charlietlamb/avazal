import { cn } from "@avazal/ui/lib/utils";
import { Suspense, useState } from "react";
import { CanvasSkeleton } from "@/documents/canvas/canvas-skeleton";
import { useRichDocumentEditor } from "@/documents/document/document-editors";
import { useAfter } from "@/documents/use-after";

const EDITOR_PATIENCE_MS = 3000;

export function CanvasEditor({
  markdown,
  onChange,
}: {
  readonly markdown: string;
  readonly onChange: (markdown: string) => void;
}) {
  const [mounted, setReady] = useState(false);
  const ready = useAfter(EDITOR_PATIENCE_MS) || mounted;
  const RichDocumentEditor = useRichDocumentEditor();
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
