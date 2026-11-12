import { Tabs } from "@avazal/ui/components/tabs/tabs";

export function ChoiceRow<Value extends string>({
  description,
  label,
  labels,
  onChange,
  value,
}: {
  readonly description: string;
  readonly label: string;
  readonly labels: Record<Value, string>;
  readonly onChange: (value: Value) => void;
  readonly value: Value;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2.5">
      <span className="flex min-w-0 flex-col">
        <span className="font-medium text-ink text-label">{label}</span>
        <span className="text-ink-muted text-xs">{description}</span>
      </span>
      <Tabs aria-label={label} size="md" variant="segmented">
        {(Object.keys(labels) as Value[]).map((option) => (
          <Tabs.Tab
            active={option === value}
            key={option}
            onClick={() => onChange(option)}
          >
            {labels[option]}
          </Tabs.Tab>
        ))}
      </Tabs>
    </div>
  );
}
