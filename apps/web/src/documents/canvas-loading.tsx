import { Button } from "@avazal/ui/components/button";
import { CanvasFrame } from "@/documents/canvas-frame";
import { CanvasSkeleton } from "@/documents/canvas-skeleton";
import {
  CANVAS_ACTIONS,
  HEADER_ICON_BUTTON,
} from "@/documents/document-header-actions";
import { DocumentSaveIndicator } from "@/documents/document-save-indicator";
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
            <Button
              aria-label={label}
              className={HEADER_ICON_BUTTON}
              disabled
              key={label}
              size="icon-sm"
              variant="bare"
            >
              <Icon aria-hidden="true" />
            </Button>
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
