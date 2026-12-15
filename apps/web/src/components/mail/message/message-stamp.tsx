import { clock12 } from "@avazal/ui/lib/time/time-label";
import type { ReactNode } from "react";

export function MessageStamp({
  date,
  children,
}: {
  readonly date: Date;
  readonly children?: ReactNode;
}) {
  return (
    <time
      className="shrink-0 text-ink-faint text-xs leading-4"
      dateTime={date.toISOString()}
    >
      {children ?? clock12(date)}
    </time>
  );
}
