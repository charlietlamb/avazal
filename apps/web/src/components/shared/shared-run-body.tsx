import { cn } from "@avazal/ui/lib/utils";
import { CheckIcon } from "@phosphor-icons/react";
import { useNow } from "@/agents/use-now";
import type { SharedRunObject } from "@/components/shared/shared-api";
import { runMeta } from "@/components/shared/shared-run-meta";
import { SharedRunState } from "@/components/shared/shared-run-state";
import { browserTimeZone } from "@/lib/browser-time-zone";

const META = "text-label leading-4.5";

export function SharedRunBody({ run }: { readonly run: SharedRunObject }) {
  const now = useNow();
  return (
    <article
      className="mx-auto flex w-full max-w-180 flex-col gap-5 pt-10 pb-12"
      data-design="shared-run"
    >
      <header className="flex items-center gap-2.5">
        <span
          aria-hidden
          className="flex size-5.5 shrink-0 items-center justify-center rounded-item bg-chip-ai font-bold text-chip-ai-ink text-micro leading-3.5"
        >
          {run.agentName.slice(0, 1).toUpperCase()}
        </span>
        <span className={cn(META, "font-semibold text-ink")}>
          {run.agentName}
        </span>
        <span className={cn(META, "min-w-0 flex-1 truncate text-ink-faint")}>
          {runMeta(run, now, browserTimeZone())}
        </span>
        <SharedRunState state={run.state} />
      </header>
      <p className="inset-ring inset-ring-hairline rounded-pane bg-background px-3.5 py-3 text-ink-body text-message leading-5.5 dark:inset-ring-0 dark:bg-raised">
        {run.prompt}
      </p>
      <ol aria-label="Steps" className="flex flex-col gap-0.5">
        {run.steps.map((step, index) => (
          <li
            className="flex h-7.5 shrink-0 items-center gap-2.5"
            key={`${step.label}-${index}`}
          >
            <CheckIcon aria-hidden className="shrink-0 text-icon" size={14} />
            <span className={cn(META, "truncate text-ink-body")}>
              {step.label}
            </span>
            {step.detail === undefined ? null : (
              <span className={cn(META, "truncate text-ink-faint")}>
                {step.detail}
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2.5 pt-1.5">
        {run.answer.map((paragraph, index) => (
          <p
            className="text-ink-body text-title leading-6"
            key={`answer-${index}`}
          >
            {paragraph}
          </p>
        ))}
      </div>
    </article>
  );
}
