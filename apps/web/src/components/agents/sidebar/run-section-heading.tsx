import { cn } from "@avazal/ui/lib/utils";
import type { RunSection } from "@/agents/run-sections";

export function RunSectionHeading({
  section,
}: {
  readonly section: RunSection;
}) {
  const needsYou = section.id === "needs";
  return (
    <h2 className="flex h-6 items-center gap-1.5 px-2.5 font-medium text-2xs text-ink-faint">
      {section.label}
      <span
        className={cn(
          "min-w-4 rounded-full px-1 text-center font-semibold tabular-nums leading-4",
          needsYou && "bg-unread text-primary-foreground"
        )}
      >
        {section.runs.length}
      </span>
    </h2>
  );
}
