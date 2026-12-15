import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { HourGutter } from "@/calendar/grid/hour-gutter";

export function CalendarTimeline({
  children,
  className,
  ref,
}: Pick<ComponentProps<"div">, "children" | "className" | "ref">) {
  return (
    <div className={cn("min-h-0 flex-1 overflow-y-auto", className)} ref={ref}>
      <div className="flex">
        <HourGutter />
        {children}
      </div>
    </div>
  );
}
