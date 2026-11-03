import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { useEventSelection } from "@/calendar/event-selection";

const SELECTED =
  "bg-menu text-ink ring-1 ring-brand-text ring-inset shadow-floating";

export function EventBlock({
  children,
  className,
  eventId,
  style,
  ...data
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly eventId: string;
  readonly style?: CSSProperties;
} & Record<`data-${string}`, string>) {
  const selection = useEventSelection();
  if (selection === null) {
    return (
      <div className={className} {...data} style={style}>
        {children}
      </div>
    );
  }
  const selected = selection.selected === eventId;
  return (
    <button
      aria-pressed={selected}
      className={cn(
        className,
        "cursor-default text-left outline-none focus-visible:ring-1 focus-visible:ring-brand-text",
        selected && SELECTED
      )}
      {...data}
      onClick={() => selection.select(eventId)}
      onPointerEnter={() => selection.warm(eventId)}
      style={style}
      type="button"
    >
      {children}
    </button>
  );
}
