import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export type PillTone = "plain" | "attention";

const TONE: Record<PillTone, string> = {
  plain:
    "bg-alpha-4 text-ink ring-border-subtle hover:bg-alpha-8 hover:ring-border",
  attention:
    "bg-attention-surface text-attention ring-attention/25 hover:ring-attention/40",
};

export const inlinePillClass = (tone: PillTone = "plain") =>
  cn(
    "mx-px inline-flex h-5.5 max-w-full items-center gap-1.25 rounded-sm px-1.75 align-middle font-medium text-sm leading-5 outline-none ring-1 ring-inset transition-colors focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3.25 [&_svg]:shrink-0",
    TONE[tone]
  );

export function PillLabel({
  children,
  detail = null,
}: {
  readonly children: ReactNode;
  readonly detail?: string | null;
}) {
  return (
    <>
      <span className="min-w-0 truncate">{children}</span>
      {detail === null ? null : (
        <span className="min-w-0 truncate font-normal text-ink-subtle">
          {detail}
        </span>
      )}
    </>
  );
}
