import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { cn } from "@avazal/ui/lib/utils";

const MARK: Readonly<Record<HarnessId, string>> = {
  capy: "Ca",
  devin: "D",
  claude: "C",
  fake: "S",
};

export function AgentMark({
  className,
  harness,
}: {
  readonly className?: string;
  readonly harness: HarnessId;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-xs bg-chip font-semibold text-3xs text-ink-secondary",
        className
      )}
    >
      {MARK[harness]}
    </span>
  );
}
