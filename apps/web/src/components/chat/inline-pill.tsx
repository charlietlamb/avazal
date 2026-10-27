import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export type PillTone = "plain" | "attention";

const TONE: Record<PillTone, string> = {
  plain:
    "bg-alpha-4 text-ink ring-border-subtle hover:bg-alpha-8 hover:ring-line-strong data-popup-open:bg-alpha-8 data-popup-open:ring-line-strong",
  attention:
    "bg-attention-surface text-attention ring-attention/25 hover:ring-attention/40 data-popup-open:ring-attention/40",
};

export const inlinePillClass = (tone: PillTone = "plain") =>
  cn(
    "mx-px inline-flex h-5.5 max-w-full items-center gap-1.25 rounded-sm pr-1.5 pl-1 align-middle font-medium text-sm leading-4.5 outline-none ring-1 ring-inset transition-colors focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3.25 [&_svg]:shrink-0",
    TONE[tone]
  );

export const PILL_ICON = "text-icon";

export const PILL_POPUP =
  "rounded-md border-[0.5px] border-edge bg-raised p-1 shadow-floating";

export function PillLabel({
  children,
  className,
  detail = null,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly detail?: ReactNode;
}) {
  return (
    <>
      <span className={cn("min-w-0 truncate", className)}>{children}</span>
      {detail === null ? null : (
        <span className="shrink-0 whitespace-nowrap font-normal text-ink-subtle text-label leading-4.5">
          {detail}
        </span>
      )}
    </>
  );
}
