import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { CaretRightIcon, FolderIcon } from "@phosphor-icons/react";
import { Fragment } from "react";
import { AgentMark } from "@/components/agents/agent-mark";
import { CaptainAvatar } from "@/components/agents/new-run/captain-avatar";

const PART = "flex min-w-0 items-center gap-1";

export function AgentBreadcrumb({
  claim: { profile, target },
}: {
  readonly claim: AgentClaim;
}) {
  const { captain, harness } = profile;
  const parts = [
    ...(harness === null
      ? []
      : [
          <span className={PART} key="harness">
            <AgentMark harness={harness} size={16} />
            {HARNESS_INFO[harness].name}
          </span>,
        ]),
    ...(captain === null
      ? []
      : [
          <span className={PART} key="captain">
            <CaptainAvatar captain={captain} className="rounded-full" />
            <span className="truncate">
              {captain.name} · {captain.crew} crew
            </span>
          </span>,
        ]),
    ...(target === null
      ? []
      : [
          <span className={PART} key="project">
            <FolderIcon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate">{target.label}</span>
          </span>,
        ]),
  ];
  return (
    <span
      className="flex min-w-0 items-center gap-1.5 text-ink-muted text-xs leading-4"
      data-design="agent-breadcrumb"
    >
      {parts.map((part, index) => (
        <Fragment key={part.key}>
          {index === 0 ? null : (
            <CaretRightIcon aria-hidden className="size-2.5 shrink-0" />
          )}
          {part}
        </Fragment>
      ))}
    </span>
  );
}
