import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useStore } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { isUsable } from "@/agents/agent-labels";
import { credentialsQuery } from "@/agents/agents-queries";
import { useNewRunForm } from "@/agents/use-new-run-form";
import { NewRunFields } from "@/components/agents/new-run/new-run-fields";

const DIRECT: RunSource = { _tag: "Direct" };

function NewRunForm({
  credentials,
  onClose,
  onStarted,
  prompt,
  source,
}: {
  readonly credentials: readonly CredentialView[];
  readonly onClose: () => void;
  readonly onStarted: (run: RunView) => void;
  readonly prompt: string;
  readonly source: RunSource;
}) {
  const { failure, form, usable } = useNewRunForm({
    credentials,
    onStarted,
    prompt,
    source,
  });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <form
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <NewRunFields form={form} source={source} usable={usable} />
      {failure === null ? null : (
        <DialogFrame.Failure reason={failure} title="Couldn't start the run" />
      )}
      <button className="hidden" type="submit" />
      <DialogFooter
        disabled={usable.length === 0}
        label="Start run"
        onCancel={onClose}
        onConfirm={submit}
        pending={submitting}
        pendingLabel="Starting…"
      />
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
  onClose,
  onStarted,
  open,
  prompt = "",
  source = DIRECT,
}: {
  readonly onClose: () => void;
  readonly onStarted: (run: RunView) => void;
  readonly open: boolean;
  readonly prompt?: string;
  readonly source?: RunSource;
}) {
  const query = useQuery(credentialsQuery());
  const credentials = query.data ?? [];
  const first = credentials.find(isUsable);
  const body =
    query.isSuccess && first === undefined ? (
      <ConnectFirst onClose={onClose} />
    ) : (
      <NewRunForm
        credentials={credentials}
        key={first?.id ?? "none"}
        onClose={onClose}
        onStarted={onStarted}
        prompt={prompt}
        source={source}
      />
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
          <DialogFrame.Description>
            Hand a task to a coding agent. It works in its own environment and
            reports back here.
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      {open ? body : null}
    </DialogFrame>
  );
}
