import {
  Select,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { cn } from "@avazal/ui/lib/utils";

export const SETTINGS_SELECT_TRIGGER =
  "h-7.5 w-56 shrink-0 justify-between rounded-control px-2.5 font-normal text-ink text-label leading-5 tracking-normal [&_svg]:size-3 [&_svg]:text-ink-faint";

const LOOK = {
  outline: {
    className: SETTINGS_SELECT_TRIGGER,
    popup: "",
    variant: "default",
  },
  pill: { className: "", popup: "w-45", variant: "pill" },
} as const;

export function OptionSelect<Value extends string | number>({
  className,
  label,
  look = "outline",
  name,
  onChange,
  options,
  value,
}: {
  readonly className?: string;
  readonly label: (value: Value) => string;
  readonly look?: keyof typeof LOOK;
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
        className={cn(LOOK[look].className, className)}
        size="sm"
        variant={LOOK[look].variant}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" className={LOOK[look].popup}>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem
              indicatorSide={look === "pill" ? "start" : "end"}
              key={option}
              value={option}
            >
              {label(option)}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
