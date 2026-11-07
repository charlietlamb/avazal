import { clock12 } from "@avazal/ui/lib/time/time-label";
import type { ReactNode } from "react";

const ROW = "flex min-h-8 shrink-0 items-center gap-2 px-6 py-1";

export const PILL =
  "flex h-6 min-w-0 items-center gap-1.5 rounded-sm bg-alpha-4 pr-2 pl-1.5 text-ink-faint text-xs ring-1 ring-border-subtle ring-inset";

function StampTime({ at }: { readonly at: Date }) {
  return (
    <time
      className="shrink-0 text-2xs text-ink-subtle tabular-nums"
      dateTime={at.toISOString()}
    >
      {clock12(at)}
    </time>
  );
}

export function SystemPill({
  at,
  children,
}: {
  readonly at: Date;
  readonly children: ReactNode;
}) {
  return (
    <div className={ROW}>
      {children}
      <StampTime at={at} />
    </div>
  );
}
