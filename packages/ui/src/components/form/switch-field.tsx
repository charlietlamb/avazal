import { Switch } from "@avazal/ui/components/inputs/switch";
import { useFieldContext } from "@avazal/ui/hooks/form/form-context";

export function SwitchField({
  description,
  label,
}: {
  readonly description: string;
  readonly label: string;
}) {
  const field = useFieldContext<boolean>();
  return (
    <label
      className="flex items-center justify-between gap-4 rounded-lg border border-border-subtle px-3 py-2.5"
      htmlFor={field.name}
    >
      <span className="flex min-w-0 flex-col">
        <span className="font-medium text-ink text-label">{label}</span>
        <span className="text-ink-muted text-xs">{description}</span>
      </span>
      <Switch
        checked={field.state.value}
        id={field.name}
        onCheckedChange={field.handleChange}
      />
    </label>
  );
}
