import type { RunView } from "@avazal/schema/agents/runs/run";
import { ComposerFrame } from "@avazal/ui/components/composer-frame/composer-frame";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";
import { NewTabBackdrop } from "@/components/new-tab/background/new-tab-backdrop";

export function AgentsHome({
  onStarted,
  prompt,
}: {
  readonly onStarted: (run: RunView) => void;
  readonly prompt: string;
}) {
  return (
    <section
      aria-label="New run composer"
      className="relative isolate flex h-full min-h-0 w-full flex-1 flex-col"
    >
      <NewTabBackdrop background={null} />
      <div className="relative min-h-0 flex-1 overflow-y-auto px-4 pt-5 [scrollbar-gutter:stable_both-edges] before:block before:h-[min(26%,15rem)]">
        <div className="mx-auto flex w-full max-w-180 flex-col gap-5 pb-6">
          <h1 className="text-balance text-center font-strong text-ink text-jumbo tracking-heading">
            What should we work on?
          </h1>
          <ComposerFrame className="rounded-panel" data-composer-card="">
            <NewRunPrompt
              context={undefined}
              initialPrompt={prompt}
              onStarted={onStarted}
              submitLabel="Start run"
            />
          </ComposerFrame>
        </div>
      </div>
    </section>
  );
}
