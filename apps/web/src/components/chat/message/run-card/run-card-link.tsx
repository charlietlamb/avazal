import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { ago } from "@avazal/ui/lib/time/time-label";
import type { ReactNode, Ref } from "react";
import { useNow } from "@/agents/use-now";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";

export function RunCardLink({
  badge,
  children,
  ref,
  run,
}: {
  readonly badge: string;
  readonly children: ReactNode;
  readonly ref: Ref<HTMLDivElement>;
  readonly run: RunView;
}) {
  const now = useNow();
  const { name } = HARNESS_INFO[run.harness];
  return (
    <RunCardFrame
      data-run-card={run.id}
      data-run-link=""
      data-run-state={run.state}
      harness={run.harness}
      line={
        <span className="text-ink-muted">
          Waiting for its pull request · started {ago(run.createdAt, now)}
        </span>
      }
      ref={ref}
      status={<span className="shrink-0 text-ink-faint">{badge}</span>}
      target={run.target}
      trailing={
        run.externalUrl === null ? undefined : (
          <a
            className={buttonVariants({ variant: "soft", size: "compact-xs" })}
            href={run.externalUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            Open in {name} ↗
          </a>
        )
      }
    >
      {children}
    </RunCardFrame>
  );
}
