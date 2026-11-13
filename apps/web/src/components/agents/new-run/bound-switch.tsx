import { Switch } from "@avazal/ui/components/inputs/switch";
import type { NewRunForm } from "@/agents/use-new-run-form";

export function BoundSwitch({ form }: { readonly form: NewRunForm }) {
  return (
    <form.Field name="bound">
      {(field) => (
        <label
          className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle px-3 py-2.5"
          htmlFor="run-bound"
        >
          <span className="flex min-w-0 flex-col">
            <span className="font-medium text-ink text-label">
              Keep in this Slack thread
            </span>
            <span className="text-ink-muted text-xs">
              The agent posts updates and questions there, and replies reach it.
            </span>
          </span>
          <Switch
            checked={field.state.value}
            id="run-bound"
            onCheckedChange={field.handleChange}
          />
        </label>
      )}
    </form.Field>
  );
}
