import type { TaskField } from "@avazal/schema/tasks/tasks";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";

const ONLY_IN_AVAZAL = "Only in Avazal";

export function AvazalMark({ field }: { readonly field: TaskField }) {
  if (field.origin !== "avazal") {
    return null;
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            aria-label={ONLY_IN_AVAZAL}
            className="pointer-events-auto relative flex shrink-0 text-ink-subtle"
            data-design="avazal-mark"
            role="img"
          />
        }
      >
        <svg
          aria-hidden="true"
          className="size-2.5"
          fill="none"
          viewBox="0 0 16 16"
        >
          <rect
            height="13"
            rx="4"
            stroke="currentColor"
            strokeWidth="1.6"
            width="13"
            x="1.5"
            y="1.5"
          />
          <circle
            cx="8"
            cy="8"
            r="2.4"
            stroke="currentColor"
            strokeWidth="1.6"
          />
        </svg>
      </TooltipTrigger>
      <TooltipContent>{ONLY_IN_AVAZAL}</TooltipContent>
    </Tooltip>
  );
}
