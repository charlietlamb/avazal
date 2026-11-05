import { Button } from "@avazal/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import type { DocumentMode } from "@/documents/document-editors";
import {
  CANVAS_ACTIONS,
  HEADER_ICON_BUTTON,
} from "@/documents/document-header-actions";
import { preloadSourceEditor } from "@/documents/editor-preload";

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
          <Button
            aria-label={label}
            aria-pressed={source}
            className={cn(HEADER_ICON_BUTTON, source && "bg-alpha-4 text-ink")}
            onClick={() => onMode(source ? "edit" : "markdown")}
            onFocus={preloadSourceEditor}
            onPointerEnter={preloadSourceEditor}
            size="icon-sm"
            variant="bare"
          />
        }
      >
        <CANVAS_ACTIONS.source.icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
