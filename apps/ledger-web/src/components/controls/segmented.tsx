import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";

export interface SegmentedOption<T extends string> {
  readonly label: string;
  readonly value: T;
}

export function Segmented<T extends string>({
  options,
  value,
  onValueChange,
  "aria-label": label,
}: {
  readonly "aria-label": string;
  readonly onValueChange: (value: T) => void;
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
}) {
  return (
    <RadioGroup
      aria-label={label}
      className="flex rounded-[7px] bg-alpha-4 p-0.5"
      onValueChange={(next) => onValueChange(next as T)}
      value={value}
    >
      {options.map((option) => (
        <Radio.Root
          className="flex h-6 w-13 shrink-0 cursor-default items-center justify-center rounded-[5px] font-medium text-ink-muted text-xs/4 outline-none data-checked:bg-raised data-checked:text-ink data-checked:shadow-[0_0_0_0.5px_#FFFFFF1A,0_1px_2px_#00000066]"
          key={option.value}
          value={option.value}
        >
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
