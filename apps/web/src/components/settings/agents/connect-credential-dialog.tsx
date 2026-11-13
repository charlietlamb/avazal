import { HARNESS_INFO, recogniseKey } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { useConnectForm } from "@/agents/use-credential-actions";
import { AgentLabel, AgentMark } from "@/components/agents/agent-mark";

const LISTED: readonly HarnessId[] = ["capy", "cursor", "devin", "claude"];

const MIN_KEY = 8;

function KeyHint({
  harness,
  value,
}: {
  readonly harness: HarnessId;
  readonly value: string;
}) {
  const { key, name } = HARNESS_INFO[harness];
  if (key === null) {
    return null;
  }
  if (value !== "" && recogniseKey(value) !== harness) {
    return (
      <span className="text-destructive">
        {name} keys start with {key.prefixes.join(" or ")}
      </span>
    );
  }
  return (
    <a
      className="inline-flex items-center gap-1 hover:text-ink"
      href={key.help}
      rel="noopener noreferrer"
      target="_blank"
    >
      Where to find a {name} key
      <ArrowSquareOutIcon aria-hidden="true" className="size-3" />
    </a>
  );
}

function ConnectForm({ onClose }: { readonly onClose: () => void }) {
  const { failure, form } = useConnectForm(onClose);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const key = useStore(form.store, (state) => state.values.key.trim());
  const harness = useStore(form.store, (state) => state.values.harness);
  const options = (
    LISTED.includes(harness) ? LISTED : [...LISTED, harness]
  ).map((id) => ({
    label: <AgentLabel harness={id}>{HARNESS_INFO[id].name}</AgentLabel>,
    value: id,
  }));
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
      <DialogFrame.Header>
        <AgentMark harness={harness} size={32} />
        <DialogFrame.Heading>
          <DialogFrame.Title>
            Connect {HARNESS_INFO[harness].name}
          </DialogFrame.Title>
          <DialogFrame.Description>
            Avazal checks the key with {HARNESS_INFO[harness].name}, then stores
            it encrypted.
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close />
      </DialogFrame.Header>
      <form.AppField name="harness">
        {(field) => (
          <field.SelectField label="Agent" options={options} size="default" />
        )}
      </form.AppField>
      <form.AppField
        listeners={{
          onChange: ({ value }) => {
            const found = recogniseKey(value.trim());
            if (found !== null && found !== harness) {
              form.setFieldValue("harness", found);
            }
          },
        }}
        name="key"
      >
        {(field) => (
          <field.TextField
            autoComplete="off"
            description={<KeyHint harness={harness} value={key} />}
            label="API key"
            placeholder={`${HARNESS_INFO[harness].key?.prefixes[0] ?? ""}…`}
            size="default"
            type="password"
          />
        )}
      </form.AppField>
      <form.AppField name="shared">
        {(field) => (
          <field.SwitchField
            description="Teammates can start runs with this key. It stays hidden."
            label="Share with the team"
          />
        )}
      </form.AppField>
      {failure === null ? null : (
        <DialogFrame.Failure
          reason={failure}
          title="Couldn't connect the key"
        />
      )}
      <button className="hidden" type="submit" />
      <DialogFooter
        disabled={key.length < MIN_KEY || recogniseKey(key) !== harness}
        label="Connect"
        onCancel={onClose}
        onConfirm={submit}
        pending={submitting}
        pendingLabel="Checking…"
      />
    </form>
  );
}

export function ConnectCredentialDialog({
  onClose,
  open,
}: {
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("key")}
      onClose={onClose}
      open={open}
      width="form"
    >
      {open ? <ConnectForm onClose={onClose} /> : null}
    </DialogFrame>
  );
}
