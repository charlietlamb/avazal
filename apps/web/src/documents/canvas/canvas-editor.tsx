import { useDelayedFlag } from "@avazal/ui/hooks/use-delayed-flag";
import { cn } from "@avazal/ui/lib/utils";
import { Suspense, useCallback, useState } from "react";
import { RichDocumentEditor } from "@/documents/document/document-editors";
import { DocumentReader } from "@/documents/document/document-reader";

const EDITOR_PATIENCE_MS = 3000;

export function CanvasEditor({
  markdown,
  onChange,
}: {
  readonly markdown: string;
  readonly onChange: (markdown: string) => void;
}) {
  const [mounted, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const ready = useDelayedFlag(true, EDITOR_PATIENCE_MS) || mounted;
  return (
    <div className="document-edit-frame relative flex w-full min-w-0 max-w-full flex-col">
      <div
        className={cn(
          "flex flex-1 flex-col",
          ready ? "opacity-100" : "opacity-0"
        )}
        inert={!ready}
      >
        <Suspense fallback={null}>
          <RichDocumentEditor
            onChange={onChange}
            onReady={onReady}
            value={markdown}
          />
        </Suspense>
      </div>
      {ready ? null : (
        <div className="document-reader-overlay pointer-events-none absolute inset-x-0 top-0">
          <DocumentReader markdown={markdown} />
        </div>
      )}
    </div>
  );
}
