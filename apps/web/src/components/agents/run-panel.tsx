import { isFinal } from "@avazal/harnesses/schema/run-state";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { routeOf } from "@avazal/schema/agents/runs/routes";
import type { RunView } from "@avazal/schema/agents/runs/run";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { Array as Arr, Option } from "effect";
import { useState } from "react";
import { useRunActions } from "@/agents/use-run-actions";
import { useRunTranscript } from "@/agents/use-run-transcript";
import { RunComposer } from "@/components/agents/composer/run-composer";
import { RunEnded } from "@/components/agents/composer/run-ended";
import { RunPane } from "@/components/agents/pane/run-pane";
import { RunHeader } from "@/components/agents/run-header";
import { RunThread } from "@/components/agents/thread/run-thread";
import { InlineError } from "@/components/errors/inline-error";

export function RunPanel({
  credentials,
  live,
  onEditPrompt,
  onStarted,
  onTogglePane,
  paneOpen,
  runId,
}: {
  readonly credentials: readonly Connection[];
  readonly live: boolean;
  readonly onEditPrompt: (prompt: string) => void;
  readonly onStarted: (run: RunView) => void;
  readonly onTogglePane: () => void;
  readonly paneOpen: boolean;
  readonly runId: AgentRunId;
}) {
  const query = useRunTranscript(runId, live);
  const actions = useRunActions(runId);
  const [cancelling, setCancelling] = useState(false);
  if (query.data === undefined) {
    return query.error ? (
      <InlineError
        error={query.error}
        onRetry={() => query.refetch()}
        subject="this run"
      />
    ) : (
      <div aria-busy="true" className="flex-1" />
    );
  }
  const { run, transcript } = query.data;
  const cancel = () => setCancelling(true);
  const delivery = routeOf(run.harness, run.access).pipe(
    Option.map((route) => route.delivery),
    Option.filter(Arr.isNonEmptyReadonlyArray)
  );
  return (
    <>
      <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <RunHeader
          onCancel={cancel}
          onTogglePane={onTogglePane}
          paneOpen={paneOpen}
          run={run}
          state={transcript.state}
        />
        <SidePane.Layout
          pane={
            paneOpen ? (
              <RunPane
                credential={credentials.find(
                  (credential) => credential.id === run.connectionId
                )}
                onCancel={cancel}
                run={run}
                transcript={transcript}
              />
            ) : null
          }
        >
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <RunThread run={run} transcript={transcript} />
            {isFinal(transcript.state) ? (
              <RunEnded
                onEditPrompt={onEditPrompt}
                onStarted={onStarted}
                run={run}
                transcript={transcript}
              />
            ) : (
              Option.match(delivery, {
                onNone: () => null,
                onSome: (options) => (
                  <RunComposer
                    key={run.id}
                    onStop={cancel}
                    options={options}
                    run={run}
                    state={transcript.state}
                  />
                ),
              })
            )}
          </div>
        </SidePane.Layout>
      </section>
      <ConfirmDialog
        confirmLabel="Cancel run"
        description="The agent stops working. Anything it already pushed stays."
        onClose={() => setCancelling(false)}
        onConfirm={actions.cancel}
        open={cancelling}
        title="Cancel this run?"
        tone="destructive"
      />
    </>
  );
}
