import {
  type Connection,
  KEY_MIN_LENGTH,
} from "@avazal/schema/agents/connections/connection";
import {
  apiKeyOf,
  harnessOfKey,
} from "@avazal/schema/agents/connections/providers";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { harnessesWith } from "@avazal/schema/agents/runs/routes";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { Option } from "effect";
import {
  type ConnectDefaults,
  useConnectForm,
} from "@/agents/use-credential-actions";
import { AgentLabel, AgentMark } from "@/components/agents/agent-mark";

const KEY_HARNESSES = harnessesWith("key");

function KeyHint({
  harness,
  mismatch,
}: {
  readonly harness: HarnessId;
  readonly mismatch: boolean;
}) {
  const key = apiKeyOf(harness);
  const { name } = HARNESS_INFO[harness];
  if (key === null) {
    return null;
  }
  if (mismatch) {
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

interface ConnectProps {
  readonly defaults?: ConnectDefaults;
  readonly onClose: () => void;
  readonly onConnected?: (key: Connection) => unknown;
}

function ConnectForm({
  defaults,
  onClose,
  onConnected = onClose,
}: ConnectProps) {
  const { failure, form } = useConnectForm(onConnected, defaults);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const key = useStore(form.store, (state) => state.values.key.trim());
  const harness = useStore(form.store, (state) => state.values.harness);
  const matches = Option.contains(harnessOfKey(key), harness);
  const options = (
    KEY_HARNESSES.includes(harness)
      ? KEY_HARNESSES
      : [...KEY_HARNESSES, harness]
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
            const found = Option.getOrNull(harnessOfKey(value.trim()));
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
            description={
              <KeyHint harness={harness} mismatch={key !== "" && !matches} />
            }
            label="API key"
            placeholder={`${apiKeyOf(harness)?.prefixes[0] ?? ""}…`}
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
        disabled={key.length < KEY_MIN_LENGTH || !matches}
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
  open,
  ...props
}: ConnectProps & { readonly open: boolean }) {
  return (
    <DialogFrame
      initialFocus={() => document.getElementById("key")}
      onClose={props.onClose}
      open={open}
      width="form"
    >
      {open ? <ConnectForm {...props} /> : null}
    </DialogFrame>
  );
}
