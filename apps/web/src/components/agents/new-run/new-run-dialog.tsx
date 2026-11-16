import type { RunView } from "@avazal/schema/agents/runs/run";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { isUsable } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { type RunContext, useNewRun } from "@/agents/use-new-run";
import { NewRunPrompt } from "@/components/agents/new-run/new-run-prompt";
import { NewRunReply } from "@/components/agents/new-run/new-run-reply";

function NewRunForm({
  context,
  onStarted,
}: {
  readonly context: RunContext | undefined;
  readonly onStarted: (run: RunView) => void;
}) {
  const run = useNewRun({ context, onStarted });
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run.submit();
      }}
    >
      <NewRunPrompt context={context} run={run} />
      {context?.source._tag === "ChatThread" ? (
        <NewRunReply form={run.form} />
      ) : null}
      {run.failure === null ? null : (
        <DialogFrame.Failure
          reason={run.failure}
          title="Couldn't start the run"
        />
      )}
    </form>
  );
}

function ConnectFirst({ onClose }: { readonly onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <>
      <DialogFrame.Note>
        No coding agent is connected yet. Connect Devin, Capy or Claude, then
        start the run.
      </DialogFrame.Note>
      <DialogFooter
        label="Connect an agent"
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          navigate({ to: "/settings/coding-agents" }).catch(() => undefined);
        }}
      />
    </>
  );
}

export function NewRunDialog({
  context,
  onClose,
  onStarted,
  open,
}: {
  readonly context?: RunContext;
  readonly onClose: () => void;
  readonly onStarted: (run: RunView) => void;
  readonly open: boolean;
}) {
  const query = useQuery(credentialsQuery());
  const connected = (query.data ?? []).some(isUsable);
  const body =
    query.isSuccess && !connected ? (
      <ConnectFirst onClose={onClose} />
    ) : (
      <NewRunForm context={context} onStarted={onStarted} />
    );
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("prompt")}
      onClose={onClose}
      open={open}
      width="form"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>New run</DialogFrame.Title>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      {open ? body : null}
    </DialogFrame>
  );
}
