import {
  type Connection,
  KEY_MIN_LENGTH,
} from "@avazal/schema/agents/connections/connection";
import {
  apiKeyOf,
  harnessOfKey,
} from "@avazal/schema/agents/connections/providers";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useStore } from "@tanstack/react-form";
import { Option } from "effect";
import { useConnectForm } from "@/agents/use-credential-actions";
import { ConnectHeader } from "@/components/settings/agents/connect/connect-header";
import { KeyHint } from "@/components/settings/agents/connect/key-hint";

export function ConnectKeyStep({
  backLabel = "Back",
  harness: initial,
  onBack,
  onConnected,
  shared = false,
}: {
  readonly backLabel?: string;
  readonly harness: HarnessId;
  readonly onBack: () => void;
  readonly onConnected: (connection: Connection) => unknown;
  readonly shared?: boolean;
}) {
  const { failure, form } = useConnectForm(onConnected, {
    harness: initial,
    shared,
  });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const key = useStore(form.store, (state) => state.values.key.trim());
  const harness = useStore(form.store, (state) => state.values.harness);
  const matches = Option.contains(harnessOfKey(key), harness);
  const { name } = HARNESS_INFO[harness];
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
      <ConnectHeader
        harness={harness}
        title={routeCopy(harness, "key").heading}
      >
        Avazal checks the key with {name}, then stores it encrypted.
      </ConnectHeader>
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
        cancelLabel={backLabel}
        disabled={key.length < KEY_MIN_LENGTH || !matches}
        label="Connect"
        onCancel={onBack}
        onConfirm={submit}
        pending={submitting}
        pendingLabel="Checking…"
      />
    </form>
  );
}
