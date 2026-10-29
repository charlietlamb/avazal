import { Button } from "@avazal/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { CodeIcon } from "@phosphor-icons/react";
import type { DocumentMode } from "@/documents/document-view";

export function DocumentModeSwitch({
  mode,
  onMode,
}: {
  readonly mode: DocumentMode;
  readonly onMode: (mode: DocumentMode) => void;
}) {
  const source = mode === "markdown";
  const label = source ? "View rendered" : "View Markdown source";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            aria-pressed={source}
            className={source ? "bg-alpha-4 text-ink" : undefined}
            onClick={() => onMode(source ? "edit" : "markdown")}
            size="icon-xs"
            variant="quiet"
          />
        }
      >
        <CodeIcon aria-hidden="true" className="size-4" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
