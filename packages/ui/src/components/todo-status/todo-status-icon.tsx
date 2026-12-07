import type { ChoiceGroup } from "@avazal/search/tasks/choice-group";
import { cn } from "@avazal/ui/lib/utils";

export type TodoStatus = ChoiceGroup | "review" | "blocked" | "triage";

const TONE = {
  triage: "text-warning",
  backlog: "text-ink-muted",
  todo: "text-ink-secondary",
  doing: "text-attention",
  review: "text-success",
  done: "text-success",
  canceled: "text-ink-faint",
  blocked: "text-destructive",
} satisfies Record<TodoStatus, string>;

export function TodoStatusIcon({
  className,
  label,
  status,
}: {
  readonly className?: string;
  readonly label?: string;
  readonly status: TodoStatus;
}) {
  return (
    <svg
      aria-hidden={label === undefined ? true : undefined}
      aria-label={label}
      className={cn("shrink-0", TONE[status], className)}
      data-todo-status={status}
      fill="none"
      height={14}
      role={label === undefined ? undefined : "img"}
      viewBox="0 0 14 14"
      width={14}
    >
      {status === "done" || status === "triage" ? (
        <circle cx={7} cy={7} fill="currentColor" r={6.3} />
      ) : (
        <circle
          cx={7}
          cy={7}
          r={5.6}
          stroke="currentColor"
          strokeDasharray={status === "backlog" ? "1.4 1.95" : undefined}
          strokeWidth={1.4}
        />
      )}
      {status === "doing" && (
        <path d="M7 3.4A3.6 3.6 0 0 1 7 10.6Z" fill="currentColor" />
      )}
      {status === "review" && (
        <path d="M7 7V3.4A3.6 3.6 0 1 1 3.4 7Z" fill="currentColor" />
      )}
      {status === "done" && (
        <path
          className="stroke-panel"
          d="M4.4 7.1l1.8 1.8 3.5-3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
        />
      )}
      {status === "triage" && (
        <path
          className="stroke-panel"
          d="M3.9 5.6h6.2M8.4 3.9l1.7 1.7-1.7 1.7M10.1 8.4H3.9M5.6 6.7 3.9 8.4l1.7 1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.2}
        />
      )}
      {status === "blocked" && (
        <>
          <path
            d="M7 4.3v3.2"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth={1.4}
          />
          <circle cx={7} cy={9.6} fill="currentColor" r={0.8} />
        </>
      )}
      {status === "canceled" && (
        <path
          d="M5 5l4 4M9 5l-4 4"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth={1.4}
        />
      )}
    </svg>
  );
}
