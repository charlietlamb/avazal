import { Switch } from "@avazal/ui/components/inputs/switch";
import type { NewRun } from "@/agents/use-new-run";

export function NewRunReply({
  form,
  onToggle,
}: {
  readonly form: NewRun["form"];
  readonly onToggle: () => void;
}) {
  return (
    <form.Field name="bound">
      {(field) => (
        <label
          className="flex w-fit items-center gap-2 px-1.5 text-ink-secondary text-xs"
          htmlFor={field.name}
          title="The agent posts updates and questions in the thread, and replies there reach it."
        >
          <Switch
            checked={field.state.value}
            id={field.name}
            onCheckedChange={(checked) => {
              field.handleChange(checked);
              onToggle();
            }}
            size="sm"
          />
          Reply in thread
        </label>
      )}
    </form.Field>
  );
}
