import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { useEventSelection } from "@/calendar/events/event-selection";

const SELECTED = "event-ring z-1 text-ink";

export function EventBlock({
  children,
  className,
  eventId,
  style,
  title,
  ...data
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly eventId: string;
  readonly style?: CSSProperties;
  readonly title?: string;
} & Record<`data-${string}`, string>) {
  const selection = useEventSelection();
  if (selection === null) {
    return (
      <div className={className} {...data} style={style} title={title}>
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
      title={title}
      type="button"
    >
      {children}
    </button>
  );
}
