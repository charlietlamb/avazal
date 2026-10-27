import { cn } from "@avazal/ui/lib/utils";

const DIVIDER = {
  day: {
    row: "h-10 pt-4.5 pb-1.5",
    label: "font-medium text-ink-subtle",
    rule: "bg-border-subtle",
    marker: { "data-day-divider": "" },
  },
  new: {
    row: "h-6",
    label: "font-semibold text-ink",
    rule: "bg-edge",
    marker: { "data-new-line": "" },
  },
} as const;

export type StreamDividerKind = keyof typeof DIVIDER;

export function StreamDivider({
  kind,
  label,
}: {
  readonly kind: StreamDividerKind;
  readonly label: string;
}) {
  const look = DIVIDER[kind];
  return (
    <div
      className={cn("flex shrink-0 items-center gap-2.5 px-6", look.row)}
      {...look.marker}
    >
      <span className={cn("shrink-0 text-xs", look.label)}>{label}</span>
      <span className={cn("h-px flex-1", look.rule)} />
    </div>
  );
}
