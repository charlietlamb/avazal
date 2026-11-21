import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";
import { AgentsIcon } from "@/components/icons/agents-icon";
import { usePaneBar } from "@/panes/frame/pane-header";

export function AgentsHome({
  onStarted,
}: {
  readonly onStarted: (run: RunView) => void;
}) {
  const bar = usePaneBar();
  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      <header
        className={cn(
          "flex h-11 shrink-0 items-center gap-2 border-border-subtle border-b px-4 font-medium text-ink text-label",
          bar.className
        )}
        data-pane-drag={bar.id ?? undefined}
      >
        {bar.lead}
        <AgentsIcon className="size-3.5 shrink-0 text-icon" />
        <h2
          className="min-w-0 flex-1 truncate"
          data-pane-title={bar.id === null ? undefined : ""}
        >
          New run
        </h2>
        {bar.trail}
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-22">
        <div className="flex w-160 max-w-full flex-col">
          <div className="flex flex-col gap-1.5 px-3">
            <h1 className="font-semibold text-[20px] text-ink leading-7 tracking-[-0.01em]">
              What should the agent do?
            </h1>
            <p className="text-ink-muted text-label">
              Pick a project and an agent. You can follow the run here, steer it
              and answer its questions.
            </p>
          </div>
          <div className="mt-6 rounded-xl bg-raised shadow-[inset_0_0_0_1px_var(--color-edge)]">
            <NewRunPrompt context={undefined} onStarted={onStarted} />
          </div>
        </div>
      </div>
    </div>
  );
}
