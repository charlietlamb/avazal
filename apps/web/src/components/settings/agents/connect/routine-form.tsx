import {
  type Connection,
  KEY_MIN_LENGTH,
} from "@avazal/schema/agents/connections/connection";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { Input } from "@avazal/ui/components/inputs/input";
import { useStore } from "@tanstack/react-form";
import { useRoutineForm } from "@/agents/use-credential-actions";

const FIELDS = [
  {
    name: "fireUrl",
    label: "Routine URL",
    placeholder:
      "https://api.anthropic.com/v1/claude_code/routines/trig_…/fire",
    type: "url",
  },
  {
    name: "token",
    label: "Token",
    placeholder: "Paste the routine's token",
    type: "password",
  },
] as const;

export function RoutineForm({
  onConnected,
}: {
  readonly onConnected: (connection: Connection) => unknown;
}) {
  const { failure, form } = useRoutineForm(onConnected);
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const ready = useStore(
    form.store,
    ({ values }) =>
      values.fireUrl.trim() !== "" &&
      values.token.trim().length >= KEY_MIN_LENGTH
  );
  return (
    <form
      className="flex flex-col gap-2"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(() => undefined);
      }}
    >
      {FIELDS.map(({ label, name, placeholder, type }) => (
        <form.Field key={name} name={name}>
          {(field) => (
            <Input
              aria-label={label}
              autoComplete="off"
              className={type === "url" ? "font-mono text-xs" : undefined}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              placeholder={placeholder}
              type={type}
              value={field.state.value}
            />
          )}
        </form.Field>
      ))}
      {failure === null ? null : (
        <DialogFrame.Failure
          reason={failure}
          title="Couldn't connect the routine"
        />
      )}
      <div className="flex items-center gap-2 pt-1">
        <span className="min-w-0 flex-1 text-ink-faint text-xs leading-4">
          Only you can start runs with it
        </span>
        <Button disabled={!ready} size="mail" type="submit" variant="default">
          {submitting ? "Checking…" : "Connect"}
        </Button>
      </div>
    </form>
  );
}
