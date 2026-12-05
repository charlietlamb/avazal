import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import { cn } from "@avazal/ui/lib/utils";
import { RAISED_SURFACE } from "@/ledger/components/controls/raised-surface";

const TRIGGER_LOOK = {
  outline: "rounded-[7px] shadow-[inset_0_0_0_1px_var(--color-line-strong)]",
  raised: cn("h-8 rounded-md pr-2.5 pl-3 text-ink", RAISED_SURFACE),
  ghost:
    "h-6.5 w-auto rounded-[7px] px-2 font-medium text-ink-muted text-xs/4 [&>svg]:size-2.75",
} as const;

export interface SelectFieldOption<T> {
  readonly label: string;
  readonly value: T;
}

export function SelectField<T extends string | number | null>({
  options,
  placeholder,
  variant = "outline",
  className,
  "aria-label": label,
}: {
  readonly "aria-label": string;
  readonly className?: string;
  readonly options: readonly SelectFieldOption<T>[];
  readonly placeholder?: string;
  readonly variant?: keyof typeof TRIGGER_LOOK;
}) {
  const field = useFieldContext<T>();
  return (
    <Select
      items={options}
      onValueChange={(value) => field.handleChange(value as T)}
      value={field.state.value}
    >
      <SelectTrigger
        aria-label={label}
        className={cn(TRIGGER_LOOK[variant], className)}
        variant="compact"
      >
        <SelectValue
          className="block grow basis-0 truncate data-placeholder:text-ink-faint"
          placeholder={placeholder}
        />
      </SelectTrigger>
      <SelectContent className="w-auto min-w-(--anchor-width) rounded-[10px] font-display shadow-[inset_0_0_0_0.5px_var(--color-edge),0_8px_24px_#00000080]">
        {options.map((option) => (
          <SelectItem
            key={String(option.value)}
            value={option.value}
            variant="compact"
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
