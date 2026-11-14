import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { AgentRunId } from "@avazal/schema/agents/runs/ids";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { useState } from "react";
import { useRunActions } from "@/agents/use-run-actions";
import { useRunTranscript } from "@/agents/use-run-transcript";
import { RunComposer } from "@/components/agents/composer/run-composer";
import { RunPane } from "@/components/agents/pane/run-pane";
import { RunHeader } from "@/components/agents/run-header";
import { RunThread } from "@/components/agents/thread/run-thread";
import { InlineError } from "@/components/errors/inline-error";

export function RunPanel({
  credentials,
  live,
  paneOpen,
  runId,
}: {
  readonly credentials: readonly CredentialView[];
  readonly live: boolean;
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
  return (
    <>
      <SidePane.Layout
        pane={
          paneOpen ? (
            <RunPane
              credential={credentials.find(
                (credential) => credential.id === run.credentialId
              )}
              onCancel={cancel}
              run={run}
              transcript={transcript}
            />
          ) : null
        }
      >
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
          <RunHeader onCancel={cancel} run={run} usage={transcript.usage} />
          <RunThread run={run} transcript={transcript} />
          <RunComposer key={run.id} run={run} state={transcript.state} />
        </section>
      </SidePane.Layout>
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
