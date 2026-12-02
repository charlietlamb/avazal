import type { RunView } from "@avazal/schema/agents/runs/run";
import type { ReactNode } from "react";
import type { NewRunDraft } from "@/agents/use-new-run";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";

export function AgentsComposer({
  draft,
  footer,
  onStarted,
  prompt,
}: {
  readonly draft?: NewRunDraft;
  readonly footer?: ReactNode;
  readonly onStarted: (run: RunView) => void;
  readonly prompt?: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-balance text-center font-strong in-data-photo:text-media-ink in-data-photo:text-shadow-lg text-ink text-jumbo tracking-heading">
        What should we work on?
      </h1>
      <div className={COMPOSER_CARD} data-composer-card="">
        <NewRunPrompt
          context={undefined}
          draft={draft}
          initialPrompt={prompt}
          onStarted={onStarted}
          submitLabel="Start run"
        />
        {footer}
      </div>
    </div>
  );
}
