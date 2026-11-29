import { Tabs } from "@avazal/ui/components/tabs/tabs";

export function CompactSwitch<Value extends string>({
  label,
  labels,
  onChange,
  value,
  values,
}: {
  readonly label: string;
  readonly labels: Readonly<Record<Value, string>>;
  readonly onChange: (value: Value) => void;
  readonly value: Value;
  readonly values: readonly Value[];
}) {
  return (
    <Tabs
      aria-label={label}
      className="h-6.5 shrink-0 self-start"
      size="md"
      variant="segmented"
    >
      {values.map((option) => (
        <Tabs.Tab
          active={option === value}
          className="h-5.5 text-xs"
          key={option}
          onClick={() => onChange(option)}
        >
          {labels[option]}
        </Tabs.Tab>
      ))}
    </Tabs>
  );
}
