import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import type { DocumentMode } from "@/documents/document/document-editors";
import { CANVAS_ACTIONS } from "@/documents/document/document-header-actions";
import { preloadSourceEditor } from "@/documents/editor/editor-preload";

export function DocumentModeSwitch({
  mode,
  onMode,
}: {
  readonly mode: DocumentMode;
  readonly onMode: (mode: DocumentMode) => void;
}) {
  const source = mode === "markdown";
  const label = source ? "View rendered" : CANVAS_ACTIONS.source.label;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <IconButton
            aria-label={label}
            aria-pressed={source}
            className={cn(source && "bg-alpha-4 text-ink")}
            look="header"
            onClick={() => onMode(source ? "edit" : "markdown")}
            onFocus={preloadSourceEditor}
            onPointerEnter={preloadSourceEditor}
          />
        }
      >
        <CANVAS_ACTIONS.source.icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
