import { IconButton } from "@avazal/ui/components/icon-button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CloseGlyph,
  OutGlyph,
  PaneDownGlyph,
  PaneUpGlyph,
} from "@/components/tasks/sheet-icons";
import type { TaskPanePosition } from "@/components/tasks/task-pane";
import { useTasks } from "@/components/tasks/tasks-context";

const BUTTON = "size-7 rounded-sm disabled:opacity-35";

export function TaskPaneHeader({
  onClose,
  onStep,
  position,
}: {
  readonly onClose: () => void;
  readonly onStep: (delta: number) => void;
  readonly position: TaskPanePosition;
}) {
  const { source } = useTasks();
  const { capabilities } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? null;
  return (
    <div
      className="flex h-11 shrink-0 items-center gap-0.5 border-border border-b pr-2.5 pl-5"
      data-design="todo-pane-header"
    >
      <span className="min-w-0 flex-1 truncate font-medium text-ink-muted text-label leading-5">
        {position.label}
      </span>
      <IconButton
        aria-label="Previous item"
        className={BUTTON}
        disabled={position.first}
        onClick={() => onStep(-1)}
        size="md"
      >
        <PaneUpGlyph />
      </IconButton>
      <IconButton
        aria-label="Next item"
        className={BUTTON}
        disabled={position.last}
        onClick={() => onStep(1)}
        size="md"
      >
        <PaneDownGlyph />
      </IconButton>
      {source.link === null || service === null ? null : (
        <Tooltip>
          <TooltipTrigger render={<span className="flex" />}>
            <a
              aria-label={`Open in ${service}`}
              className={cn(iconButtonVariants({ size: "md" }), BUTTON)}
              href={source.link.webUrl}
              rel="noreferrer"
              target="_blank"
            >
              <OutGlyph />
            </a>
          </TooltipTrigger>
          <TooltipContent side="bottom">{`Open in ${service}`}</TooltipContent>
        </Tooltip>
      )}
      <IconButton
        aria-label="Close"
        className={BUTTON}
        onClick={onClose}
        size="md"
      >
        <CloseGlyph />
      </IconButton>
    </div>
  );
}
