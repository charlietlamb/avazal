import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import { elapsed, STATE_LABEL } from "@avazal/schema/agents/runs/describe";
import { isFinal } from "@avazal/schema/agents/runs/events";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Button } from "@avazal/ui/components/buttons/button";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { GitPullRequestIcon } from "@phosphor-icons/react";
import { keyOwner, sourceLabel } from "@/agents/agent-labels";
import { useNow } from "@/agents/use-now";
import { AgentMark } from "@/components/agents/agent-mark";
import { PaneRow } from "@/components/agents/pane/pane-row";
import { PaneSection } from "@/components/agents/pane/pane-section";
import { SlackBinding } from "@/components/agents/pane/slack-binding";

export function RunPane({
  credential,
  onCancel,
  run,
  transcript,
}: {
  readonly credential: CredentialView | undefined;
  readonly onCancel: () => void;
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const now = useNow();
  const info = HARNESS_INFO[run.harness];
  const ended = isFinal(transcript.state);
  const pullRequest = transcript.parts.findLast(
    (part) => part._tag === "PullRequest"
  );
  const owner = keyOwner(credential);
  const context = sourceLabel(run.source);
  return (
    <SidePane aria-label="Run">
      <SidePane.Header size="pane">
        <SidePane.Header.Title>Run</SidePane.Header.Title>
      </SidePane.Header>
      <SidePane.Body>
        <dl className="flex flex-col py-2">
          <PaneRow label="Status">
            {STATE_LABEL[transcript.state]}
            <span className="text-ink-faint">
              · {elapsed(run.createdAt, ended ? run.updatedAt : now)}
            </span>
          </PaneRow>
          <PaneRow label="Agent">
            <AgentMark harness={run.harness} />
            {info.name}
            {owner === null ? null : (
              <span className="text-ink-faint">· {owner}</span>
            )}
          </PaneRow>
          <PaneRow label={info.targetLabel}>
            {run.target?.label ?? (
              <span className="text-ink-faint">Not set</span>
            )}
          </PaneRow>
          <PaneRow label="Pull request">
            {pullRequest?._tag === "PullRequest" ? (
              <a
                className="flex min-w-0 items-center gap-1.5 text-ink hover:underline"
                href={pullRequest.url}
                rel="noreferrer noopener"
                target="_blank"
              >
                <GitPullRequestIcon className="size-3.5 shrink-0" />
                <span className="truncate">
                  {pullRequest.number === null
                    ? pullRequest.url
                    : `#${pullRequest.number}`}
                </span>
              </a>
            ) : (
              <span className="text-ink-faint">Not opened yet</span>
            )}
          </PaneRow>
        </dl>
        <SlackBinding run={run} />
        <PaneSection title="Context sent">
          <p className="truncate text-ink-body text-label">
            {context ?? "The prompt"}
          </p>
        </PaneSection>
        <div className="mt-auto flex items-center gap-2 border-border-subtle border-t px-4 py-3">
          <Button disabled size="mail" variant="line">
            Hand off…
          </Button>
          <Button
            className="text-destructive"
            disabled={ended}
            onClick={onCancel}
            size="mail"
            variant="ghost"
          >
            Cancel run
          </Button>
        </div>
      </SidePane.Body>
    </SidePane>
  );
}
