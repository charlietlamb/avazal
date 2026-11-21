import { cn } from "@avazal/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";
import { focusPane } from "@/panes/pane-store";

/* A flex child of the grid: grows by its weight, never below its minimum. */
export function PaneSlot({
  axis,
  children,
  className,
  column = false,
  docked = false,
  focusId = null,
  focused = false,
  hidden,
  id,
  min,
  weight,
}: {
  readonly axis: "x" | "y";
  readonly children: ReactNode;
  readonly className?: string;
  readonly column?: boolean;
  readonly docked?: boolean;
  readonly focusId?: string | null;
  readonly focused?: boolean;
  readonly hidden: boolean;
  readonly id: string;
  readonly min: number;
  readonly weight: number;
}) {
  const size: CSSProperties = {
    flex: `${weight} 1 0px`,
    [axis === "x" ? "minWidth" : "minHeight"]: min,
  };
  const style: CSSProperties =
    focusId === null
      ? size
      : { ...size, viewTransitionName: `pane-${focusId}` };
  return (
    <div
      className={cn("flex min-h-0 min-w-0 outline-none", className)}
      data-focused={focused ? "" : undefined}
      data-pane-card={focusId ?? undefined}
      data-pane-column={column ? id : undefined}
      data-pane-docked={docked ? "" : undefined}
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
