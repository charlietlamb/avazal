import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { CaretRightIcon, FolderIcon } from "@phosphor-icons/react";
import { Fragment } from "react";
import { AgentMark } from "@/components/agents/agent-mark";

export function AgentBreadcrumb({
  claim: { profile, target },
  name,
}: {
  readonly claim: AgentClaim;
  readonly name: string;
}) {
  const { captain, harness } = profile;
  const provider = harness === null ? null : HARNESS_INFO[harness].name;
  const project = target?.label.trim();
  const hasProject = project !== undefined && project.length > 0;
  const parts = [
    ...(harness === null || provider === name
      ? []
      : [
          <span className="flex shrink-0 items-center gap-1" key="harness">
            <AgentMark harness={harness} size={16} />
            <span>{provider}</span>
          </span>,
        ]),
    ...(captain === null
      ? []
      : [
          <span className="shrink-0 whitespace-nowrap" key="crew">
            {captain.crew} crew
          </span>,
        ]),
    ...(hasProject
      ? [
          <span className="flex min-w-0 items-center gap-1" key="project">
            <FolderIcon aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate" title={project}>
              {project}
            </span>
          </span>,
        ]
      : []),
  ];
  if (parts.length === 0) {
    return null;
  }
  return (
    <span
      className="flex min-w-0 items-center gap-1.5 text-ink-muted text-xs"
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
