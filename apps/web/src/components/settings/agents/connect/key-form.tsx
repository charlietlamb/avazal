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
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Input } from "@avazal/ui/components/inputs/input";
import { Switch } from "@avazal/ui/components/inputs/switch";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { useStore } from "@tanstack/react-form";
import { Option } from "effect";
import { useConnectForm } from "@/agents/use-credential-actions";

function KeyNote({
  detected,
  harness,
  typed,
}: {
  readonly detected: HarnessId | null;
  readonly harness: HarnessId;
  readonly typed: boolean;
}) {
  const key = apiKeyOf(harness);
  const { name } = HARNESS_INFO[harness];
  if (typed && detected === null) {
    return (
      <span className="text-destructive">
        {name} keys start with {key?.prefixes.join(" or ")}
      </span>
    );
  }
  if (detected !== null && detected !== harness) {
    const other = HARNESS_INFO[detected].name;
    return (
      <span>
        That's a {other} key. It connects {other}.
      </span>
    );
  }
  return key === null ? null : (
    <a
      className="inline-flex w-fit items-center gap-1 rounded-xs outline-none transition-colors hover:text-ink focus-visible:text-ink focus-visible:underline"
      href={key.help}
      rel="noopener noreferrer"
      target="_blank"
    >
      Where to find a {name} key
      <ArrowSquareOutIcon aria-hidden="true" className="size-3" />
    </a>
  );
}

export function KeyForm({
  harness,
  onConnected,
  shared = false,
}: {
  readonly harness: HarnessId;
  readonly onConnected: (connection: Connection) => unknown;
  readonly shared?: boolean;
}) {
  const { failure, form } = useConnectForm(onConnected, shared);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const key = useStore(form.store, (state) => state.values.key.trim());
  const detected = Option.getOrNull(harnessOfKey(key));
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      <div className="flex flex-col gap-1.5 text-ink-faint text-xs leading-4">
        <label
          className="font-medium text-ink-muted text-xs leading-4"
          htmlFor="connect-key"
        >
          {routeCopy(harness, "key").title}
        </label>
        <form.Field name="key">
          {(field) => (
            <Input
              autoComplete="off"
              className="font-mono"
              id="connect-key"
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder={`${apiKeyOf(harness)?.prefixes[0] ?? ""}…`}
              type="password"
              value={field.state.value}
            />
          )}
        </form.Field>
        <KeyNote detected={detected} harness={harness} typed={key !== ""} />
      </div>
      {failure === null ? null : (
        <DialogFrame.Failure
          reason={failure}
          title="Couldn't connect the key"
        />
      )}
      <div className="flex items-center gap-2">
        <form.Field name="shared">
          {(field) => (
            <label
              className="flex min-w-0 flex-1 items-center gap-2 text-ink-body text-label leading-5"
              htmlFor="connect-shared"
            >
              <Switch
                checked={field.state.value}
                id="connect-shared"
                onCheckedChange={field.handleChange}
                size="sm"
              />
              Share with the team
            </label>
          )}
        </form.Field>
        <Button
          disabled={key.length < KEY_MIN_LENGTH || detected === null}
          size="mail"
          type="submit"
          variant="default"
        >
          {submitting ? "Checking…" : "Connect"}
        </Button>
      </div>
    </form>
  );
}
