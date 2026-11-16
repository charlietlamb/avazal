import { Switch } from "@avazal/ui/components/inputs/switch";
import type { NewRun } from "@/agents/use-new-run";

export function NewRunReply({ form }: { readonly form: NewRun["form"] }) {
  return (
    <form.Field name="bound">
      {(field) => (
        <label
          className="flex items-center justify-end gap-2 text-ink-secondary text-xs"
          htmlFor={field.name}
          title="The agent posts updates and questions in the thread, and replies there reach it."
        >
          Reply in thread
          <Switch
            checked={field.state.value}
            id={field.name}
            onCheckedChange={field.handleChange}
            size="sm"
          />
        </label>
      )}
    </form.Field>
  );
}
