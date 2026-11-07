import { cn } from "@avazal/ui/lib/utils";

export function RailPresence({
  away,
  paused,
}: {
  readonly away: boolean;
  readonly paused: boolean;
}) {
  if (paused) {
    return (
      <span className="absolute -right-1 -bottom-1 flex size-3.25 items-center justify-center rounded-full bg-ink-ghost font-bold text-5xs text-ink ring-2 ring-background">
        z
      </span>
    );
  }
  return (
    <span
      className={cn(
        "absolute -right-0.75 -bottom-0.75 size-2.5 rounded-full ring-2 ring-background",
        away ? "inset-ring-[1.3px] inset-ring-ink-faint" : "bg-presence"
      )}
    />
  );
}
