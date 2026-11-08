import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { CanvasFrame } from "@/documents/canvas/canvas-frame";
import { CanvasSkeleton } from "@/documents/canvas/canvas-skeleton";
import { CANVAS_ACTIONS } from "@/documents/document/document-header-actions";
import { DocumentSaveIndicator } from "@/documents/document/document-save-indicator";
import { useAfter } from "@/documents/use-after";

const SLOW_MS = 4000;

const RESTING_ACTIONS = Object.values(CANVAS_ACTIONS);

export function CanvasLoading() {
  const slow = useAfter(SLOW_MS);
  return (
    <CanvasFrame
      actions={
        <>
          <DocumentSaveIndicator
            status={
              slow ? "Slack is slow, still trying…" : "Opening from Slack…"
            }
          />
          {RESTING_ACTIONS.map(({ icon: Icon, label }) => (
            <IconButton aria-label={label} disabled key={label} look="header">
              <Icon aria-hidden="true" />
            </IconButton>
          ))}
        </>
      }
      label="Opening canvas"
    >
      <div className="flex flex-1 flex-col" data-document-layout="canvas">
        <CanvasSkeleton />
      </div>
    </CanvasFrame>
  );
}
