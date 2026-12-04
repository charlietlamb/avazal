import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { CommentGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { useDelayedFlag } from "@avazal/ui/hooks/use-delayed-flag";
import { CloudCheckIcon } from "@phosphor-icons/react";
import { CanvasFrame } from "@/documents/canvas/canvas-frame";
import { CanvasSkeleton } from "@/documents/canvas/canvas-skeleton";
import { CANVAS_ACTIONS } from "@/documents/document/document-header-actions";
import { DocumentSaveIndicator } from "@/documents/document/document-save-indicator";
import { HeaderRule } from "@/viewables/header-rule";
import { ViewableActionsPlaceholder } from "@/viewables/viewable-actions-placeholder";

const SLOW_MS = 4000;

const TOOLS = [
  { icon: CloudCheckIcon, label: "Sync" },
  { icon: CommentGlyph, label: "Comments" },
  CANVAS_ACTIONS.source,
];

export function CanvasLoading() {
  const slow = useDelayedFlag(true, SLOW_MS);
  return (
    <CanvasFrame
      actions={
        <>
          {slow ? (
            <DocumentSaveIndicator status="Slack is slow, still trying…" />
          ) : null}
          {TOOLS.map(({ icon: Icon, label }) => (
            <IconButton aria-label={label} disabled key={label} look="header">
              <Icon aria-hidden="true" />
            </IconButton>
          ))}
          <HeaderRule />
          <ViewableActionsPlaceholder />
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
