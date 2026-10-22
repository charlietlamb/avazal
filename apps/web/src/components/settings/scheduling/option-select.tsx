import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select";
import { SelectContent } from "@avazal/ui/components/ui/select-content";
import { cn } from "@avazal/ui/lib/utils";

export function OptionSelect<Value extends string | number>({
  className,
  label,
  name,
  onChange,
  options,
  value,
}: {
  readonly className: string;
  readonly label: (value: Value) => string;
  readonly name: string;
  readonly onChange: (value: Value) => void;
  readonly options: readonly Value[];
  readonly value: Value;
}) {
  return (
    <Select<Value>
      items={options.map((option) => ({
        label: label(option),
        value: option,
      }))}
      onValueChange={(next) => {
        if (next !== null) {
          onChange(next);
        }
      }}
      value={value}
    >
      <SelectTrigger
        aria-label={name}
        className={cn(
          "h-7.5 shrink-0 justify-between rounded-control px-2.5 font-normal text-ink text-label leading-5 tracking-normal [&_svg]:size-3 [&_svg]:text-ink-faint",
          className
        )}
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
  );
}
