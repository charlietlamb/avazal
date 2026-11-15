import { cn } from "@avazal/ui/lib/utils";
import {
  type CSSProperties,
  type ReactNode,
  useLayoutEffect,
  useState,
} from "react";
import { isSettling } from "@/panes/drag/pane-settle";
import { focusPane } from "@/panes/pane-store";

/* A flex child of the grid: grows by its weight, never below its minimum. */
export function PaneSlot({
  axis,
  children,
  className,
  column = false,
  focusId = null,
  grow,
  hidden,
  id,
  min,
  weight,
}: {
  readonly axis: "x" | "y";
  readonly children: ReactNode;
  readonly className?: string;
  readonly column?: boolean;
  readonly focusId?: string | null;
  readonly grow: boolean;
  readonly hidden: boolean;
  readonly id: string;
  readonly min: number;
  readonly weight: number;
}) {
  /* A freshly placed slot starts at nothing and grows into its share. */
  const [entered, setEntered] = useState(!grow || isSettling());
  useLayoutEffect(() => {
    if (entered) {
      return;
    }
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, [entered]);
  const size: CSSProperties = entered
    ? {
        flex: `${weight} 1 0px`,
        [axis === "x" ? "minWidth" : "minHeight"]: min,
      }
    : { flex: "0.0001 1 0px", [axis === "x" ? "minWidth" : "minHeight"]: 0 };
  const style: CSSProperties =
    focusId === null
      ? size
      : { ...size, viewTransitionName: `pane-${focusId}` };
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 outline-none in-data-resizing:transition-none transition-[flex-grow,min-width,min-height] duration-200 ease-out motion-reduce:transition-none",
        className
      )}
      data-pane-card={focusId ?? undefined}
      data-pane-column={column ? id : undefined}
      data-pane-slot={id}
      hidden={hidden}
      onFocusCapture={focusId === null ? undefined : () => focusPane(focusId)}
      onPointerDownCapture={
        focusId === null ? undefined : () => focusPane(focusId)
      }
      style={style}
      tabIndex={focusId === null ? undefined : -1}
    >
      {children}
    </div>
  );
}
