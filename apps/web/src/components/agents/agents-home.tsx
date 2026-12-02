import type { RunView } from "@avazal/schema/agents/runs/run";
import { cn } from "@avazal/ui/lib/utils";
import { PlusIcon } from "@phosphor-icons/react";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";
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
      <section
        aria-label="New run composer"
        className="relative isolate min-h-0 flex-1"
      >
        <NewTabBackdrop background={null} />
        <div className="relative h-full overflow-y-auto px-4 pt-5 [scrollbar-gutter:stable_both-edges] before:block before:h-[min(26%,15rem)]">
          <div className="mx-auto flex w-full max-w-180 flex-col gap-5 pb-6">
            <h1 className="text-balance text-center font-strong text-ink text-jumbo tracking-heading">
              What should we work on?
            </h1>
            <div className={COMPOSER_CARD} data-composer-card="">
              <NewRunPrompt
                context={undefined}
                initialPrompt={prompt}
                onStarted={onStarted}
                submitLabel="Start run"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
