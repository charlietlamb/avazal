import type { RunView } from "@avazal/schema/agents/runs/run";
import { AgentsComposer } from "@/components/agents/new-run/agents-composer";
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
      className="relative isolate min-h-0 min-w-0 flex-1"
    >
      <NewTabBackdrop background={null} />
      <div className="relative h-full overflow-y-auto px-4 pt-5 [scrollbar-gutter:stable_both-edges] before:block before:h-[min(26%,15rem)]">
        <div className="mx-auto w-full max-w-180 pb-6">
          <AgentsComposer onStarted={onStarted} prompt={prompt} />
        </div>
      </div>
    </section>
  );
}
