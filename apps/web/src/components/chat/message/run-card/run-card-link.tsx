import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { ago } from "@avazal/ui/lib/time/time-label";
import { CircleNotchIcon } from "@phosphor-icons/react";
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
      actions={
        run.externalUrl === null ? null : (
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
      data-run-card={run.id}
      data-run-link=""
      data-run-state={run.state}
      harness={run.harness}
      ref={ref}
      status={<span className="ml-auto text-ink-faint">{badge}</span>}
      target={run.target}
    >
      <div className="box-content flex h-15 items-center gap-2.5 pt-0.5 pr-3 pb-2.5 pl-3">
        <CircleNotchIcon
          aria-hidden="true"
          className="size-4 shrink-0 animate-spin text-ink-muted motion-reduce:animate-none"
        />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="font-medium text-ink text-label leading-4.5">
            Working in {name}
          </p>
          <p className="truncate text-ink-muted">
            Waiting for its pull request · started {ago(run.createdAt, now)}
          </p>
        </div>
      </div>
      {children}
    </RunCardFrame>
  );
}
