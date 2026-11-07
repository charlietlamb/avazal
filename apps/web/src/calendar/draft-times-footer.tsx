import type { DraftTimes } from "@avazal/schema/mail/ai";
import { tagVariants } from "@avazal/ui/lib/styles/buttons/tag-variants";
import { cn } from "@avazal/ui/lib/utils";

export function DraftTimesFooter({
  times,
}: {
  readonly times: DraftTimes | null;
}) {
  if (times === null || times.slots.length === 0) {
    return null;
  }
  const taken = new Set(times.taken.map((slot) => slot.label));
  return (
    <footer className="flex shrink-0 flex-wrap items-center gap-2 border-border border-t px-4 py-3">
      <span className="text-ink-muted text-xs leading-4">In draft</span>
      {times.slots.map((slot) => (
        <span
          className={tagVariants({
            size: "sm",
            className: cn(
              "tabular-nums",
              taken.has(slot.label)
                ? "text-warning-ink line-through"
                : "text-ink-body"
            ),
          })}
          key={slot.label}
        >
          {slot.label}
        </span>
      ))}
    </footer>
  );
}
