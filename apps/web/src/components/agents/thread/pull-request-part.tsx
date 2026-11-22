import type { PullRequestPart as PullRequest } from "@avazal/schema/agents/runs/transcript";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import { MilestoneRow } from "@/components/agents/thread/milestone-row";

const VERB: Readonly<Record<PullRequest["state"], string>> = {
  open: "Opened pull request",
  merged: "Merged pull request",
  closed: "Closed pull request",
};

export function PullRequestPart({ part }: { readonly part: PullRequest }) {
  return (
    <MilestoneRow icon={<GitPullRequestIcon />}>
      {VERB[part.state]}{" "}
      <a
        className="font-medium text-ink underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
        href={part.url}
        rel="noreferrer noopener"
        target="_blank"
      >
        {part.number === null ? null : `#${part.number} `}
        {part.title ?? part.url}
      </a>
    </MilestoneRow>
  );
}
