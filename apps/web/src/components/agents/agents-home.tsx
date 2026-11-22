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
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-22">
        <div className="flex w-160 max-w-full flex-col gap-4">
          <h1 className="px-7 font-semibold text-ink text-page tracking-[-0.01em]">
            What should the agent do?
          </h1>
          <div className={COMPOSER_CARD} data-composer-card="">
            <NewRunPrompt
              context={undefined}
              initialPrompt={prompt}
              onStarted={onStarted}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
