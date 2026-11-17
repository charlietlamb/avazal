import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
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
      role="alert"
    >
      <span className="shrink-0 font-medium text-ink">Couldn't start</span>
      <span className="min-w-0 flex-1 truncate text-ink-muted">
        {failure.reason}
      </span>
      <button
        className={buttonVariants({ variant: "soft", size: "compact-xs" })}
        onClick={failure.retry}
        type="button"
      >
        Retry
      </button>
    </div>
  );
}
