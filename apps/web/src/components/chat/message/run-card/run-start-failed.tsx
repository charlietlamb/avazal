import { Button } from "@avazal/ui/components/buttons/button";
import type { StartFailure } from "@/agents/run-starts";

export function RunStartFailed({
  failure,
}: {
  readonly failure: StartFailure;
}) {
  return (
    <div
      className="mt-2 flex h-7 max-w-xl items-center gap-2 rounded-md bg-fill-card pr-1.5 pl-2.5 text-xs ring-1 ring-border ring-inset"
      data-run-start-failed=""
    >
      <span className="shrink-0 font-medium text-ink">Couldn't start</span>
      <span className="min-w-0 flex-1 truncate text-ink-muted">
        {failure.reason}
      </span>
      <Button
        onClick={failure.retry}
        size="compact-xs"
        type="button"
        variant="soft"
      >
        Retry
      </Button>
    </div>
  );
}
