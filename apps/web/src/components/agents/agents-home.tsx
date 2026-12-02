import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@phosphor-icons/react";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { usePaneBar } from "@/panes/frame/pane-header";

export function AgentsHome({
  onStarted,
  prompt,
}: {
  readonly onStarted: (run: RunView) => void;
  readonly prompt: string;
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
        <PlusIcon className="size-3.5 shrink-0 text-icon" />
        <h2
          className="min-w-0 flex-1 truncate"
          data-pane-title={bar.id === null ? undefined : ""}
        >
          New run
        </h2>
        {bar.trail}
      </header>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 py-7">
        <div className="flex w-160 max-w-full shrink-0 flex-col gap-5">
          <div className="flex flex-col gap-1 px-0.5">
            <h1 className="font-semibold text-2xl text-ink leading-8 tracking-tight">
              Start an agent run
            </h1>
            <p className="text-ink-muted text-label leading-5">
              Send a one-off task to a coding agent.
            </p>
          </div>
          <div className={COMPOSER_CARD} data-composer-card="">
            <NewRunPrompt
              context={undefined}
              initialPrompt={prompt}
              layout="editor"
              onStarted={onStarted}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
