import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import {
  describeSteps,
  latestPart,
  transcriptSteps,
} from "@avazal/schema/agents/runs/describe";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Transcript } from "@avazal/schema/agents/runs/transcript";
import { Button } from "@avazal/ui/components/buttons/button";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { keyOwner, sourceLabel } from "@/agents/agent-labels";
import { usageLabel } from "@/agents/run-format";
import { AgentMark } from "@/components/agents/agent-mark";
import { PanePullRequest } from "@/components/agents/pane/pane-pull-request";
import { PaneRow } from "@/components/agents/pane/pane-row";
import { PaneSection } from "@/components/agents/pane/pane-section";
import { SlackBinding } from "@/components/agents/pane/slack-binding";
import { openExternal } from "@/components/agents/run-menu";
import { RunStatus } from "@/components/agents/run-status";
import { RunArtifacts } from "@/viewables/artifacts/run-artifacts";

export function RunPane({
  credential,
  onCancel,
  run,
  transcript,
}: {
  readonly credential: Connection | undefined;
  readonly onCancel: () => void;
  readonly run: RunView;
  readonly transcript: Transcript;
}) {
  const info = HARNESS_INFO[run.harness];
  const owner = keyOwner(credential);
  const usage = usageLabel(transcript.usage);
  const steps = transcriptSteps(transcript);
  return (
    <SidePane aria-label="Run details" data-run-pane="">
      <SidePane.Body className="gap-5 px-4 pt-3 pb-4">
        <dl className="flex flex-col">
          <PaneRow label="Status">
            <RunStatus
              from={run.createdAt}
              settled="age"
              settledAt={run.updatedAt}
              state={transcript.state}
            />
          </PaneRow>
          <PaneRow label="Agent">
            <AgentMark harness={run.harness} />
            {info.name}
            {owner === null ? null : (
              <span className="text-ink-faint">· {owner}</span>
            )}
          </PaneRow>
          {run.target === null ? null : (
            <PaneRow label={info.targetLabel}>
              <span className="truncate">{run.target.label}</span>
            </PaneRow>
          )}
          <PaneRow label="Started from">
            <span className="truncate">
              {sourceLabel(run.source) ?? "Agents"}
            </span>
          </PaneRow>
          {usage === "" ? null : (
            <PaneRow label="Model">
              <span className="truncate" data-usage="">
                {usage}
              </span>
            </PaneRow>
          )}
        </dl>
        <PaneSection title="Pull request">
          <PanePullRequest
            agent={info.name}
            ended={isFinal(transcript.state)}
            part={latestPart(transcript, "PullRequest")}
          />
        </PaneSection>
        {transcript.artifacts.length === 0 ? null : (
          <PaneSection meta={transcript.artifacts.length} title="Outputs">
            <RunArtifacts artifacts={transcript.artifacts} />
          </PaneSection>
        )}
        {steps.length === 0 ? null : (
          <PaneSection meta={steps.length} title="Steps">
            <p className="text-ink-muted text-label first-letter:uppercase">
              {describeSteps(steps)}
            </p>
          </PaneSection>
        )}
        <SlackBinding run={run} />
        <div className="mt-auto flex items-center gap-2">
          {run.externalUrl === null ? null : (
            <Button
              onClick={() => openExternal(run.externalUrl)}
              size="mail-sm"
              variant="line"
            >
              Open in {info.name}
              <ArrowUpRightIcon className="size-3" />
            </Button>
          )}
          {isFinal(transcript.state) ? null : (
            <Button
              className="text-destructive"
              onClick={onCancel}
              size="mail-sm"
              variant="ghost"
            >
              Cancel run
            </Button>
          )}
        </div>
      </SidePane.Body>
    </SidePane>
  );
}
