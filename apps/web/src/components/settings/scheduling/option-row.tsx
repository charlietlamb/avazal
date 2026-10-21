import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select";
import { SelectContent } from "@avazal/ui/components/ui/select-content";
import { SettingsRow } from "@/components/settings/settings-row";

export function OptionRow<Value extends string | number>({
  description,
  label,
  onChange,
  options,
  title,
  value,
}: {
  readonly description: string;
  readonly label: (value: Value) => string;
  readonly onChange: (value: Value) => void;
  readonly options: readonly Value[];
  readonly title: string;
  readonly value: Value;
}) {
  return (
    <SettingsRow
      control={
        <Select
          items={options.map((option) => ({
            label: label(option),
            value: option,
          }))}
          onValueChange={(next) => {
            if (next !== null && next !== undefined) {
              onChange(next as Value);
            }
          }}
          value={value}
        >
          <SelectTrigger
            aria-label={title}
            className="w-56 justify-between font-normal text-[13px]"
            size="sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {label(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
      description={description}
      title={title}
    />
  );
}
