import { Switch } from "@avazal/ui/components/inputs/switch";
import type { IdentityForm } from "@/settings/agents/use-agent-identities";

export function IdentityEnabledField({
  form,
}: {
  readonly form: IdentityForm;
}) {
  return (
    <form.Field name="enabled">
      {(field) => (
        <label
          className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle px-3 py-2.5"
          htmlFor="identity-enabled"
        >
          <span className="flex min-w-0 flex-col">
            <span className="font-medium text-ink text-label">Active</span>
            <span className="text-ink-muted text-xs">
              Paused identities can't sign in, post or be prompted.
            </span>
          </span>
          <Switch
            checked={field.state.value}
            id="identity-enabled"
            onCheckedChange={field.handleChange}
          />
        </label>
      )}
    </form.Field>
  );
}
