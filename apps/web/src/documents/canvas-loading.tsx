import { Button } from "@avazal/ui/components/button";
import {
  ArrowSquareOutIcon,
  CodeIcon,
  CopyIcon,
  DotsThreeIcon,
} from "@phosphor-icons/react";
import { CanvasFrame } from "@/documents/canvas-frame";
import { CanvasSkeleton } from "@/documents/canvas-skeleton";
import { HEADER_ICON_BUTTON } from "@/documents/document-header-actions";
import { DocumentSaveIndicator } from "@/documents/document-save-indicator";
import { useAfter } from "@/documents/use-after";

const SLOW_MS = 4000;

const RESTING_ACTIONS = [
  { label: "View Markdown source", icon: CodeIcon },
  { label: "Copy Markdown", icon: CopyIcon },
  { label: "Open in Slack", icon: ArrowSquareOutIcon },
  { label: "More canvas actions", icon: DotsThreeIcon },
] as const;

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
