import { Button } from "@avazal/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { CodeIcon, EyeIcon, TextTIcon } from "@phosphor-icons/react";
import type { DocumentMode } from "@/documents/document-view";

const VIEWS = {
  read: { label: "Read", icon: EyeIcon },
  edit: { label: "Edit", icon: TextTIcon },
  markdown: { label: "Markdown", icon: CodeIcon },
};
export function DocumentModeSwitch({
  mode,
  onMode,
  modes,
}: {
  readonly mode: DocumentMode;
  readonly onMode: (mode: DocumentMode) => void;
  readonly modes: readonly DocumentMode[];
}) {
  const sourceToggle = !modes.includes("read");
  const visibleModes = sourceToggle
    ? ([mode === "markdown" ? "edit" : "markdown"] as const)
    : modes;
  return (
    <fieldset
      aria-label="Document view"
      className="flex shrink-0 items-center gap-0.5"
    >
      {visibleModes.map((item) => {
        const { label, icon: Icon } = VIEWS[item];
        return (
          <Tooltip key={item}>
            <TooltipTrigger
              render={
                <Button
                  aria-label={label}
                  aria-pressed={mode === item}
                  className={cn(
                    !sourceToggle && mode === item && "bg-alpha-4 text-ink"
                  )}
                  onClick={() => onMode(item)}
                  size="icon-xs"
                  variant="quiet"
                />
              }
            >
              <Icon aria-hidden="true" className="size-4" />
            </TooltipTrigger>
            <TooltipContent>
              {item === "markdown" ? "Edit Markdown source" : label}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </fieldset>
  );
}
