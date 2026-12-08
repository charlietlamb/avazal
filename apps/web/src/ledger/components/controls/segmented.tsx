import { cn } from "@avazal/ui/lib/utils";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";

import type { Ref } from "react";

export interface SegmentedOption<T extends string> {
  readonly detail?: string;
  readonly label: string;
  readonly ref?: Ref<HTMLSpanElement>;
  readonly value: T;
}

export function Segmented<T extends string>({
  className,
  options,
  value,
  onValueChange,
  "aria-label": label,
}: {
  readonly "aria-label": string;
  readonly className?: string;
  readonly onValueChange: (value: T) => void;
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
}) {
  return (
    <RadioGroup
      aria-label={label}
      className={cn("flex rounded-[7px] bg-alpha-4 p-0.5", className)}
      onValueChange={(next) => onValueChange(next as T)}
      value={value}
    >
      {options.map((option) => (
        <Radio.Root
          className="flex h-6 min-w-13 shrink-0 cursor-default items-center justify-center gap-1.5 rounded-[5px] px-2.5 font-medium text-ink-muted text-xs/4 outline-none data-checked:bg-raised data-checked:text-ink data-checked:shadow-[0_0_0_0.5px_#FFFFFF1A,0_1px_2px_#00000066]"
          key={option.value}
          ref={option.ref}
          value={option.value}
        >
          {option.label}
          {option.detail === undefined ? null : (
            <span className="font-normal text-ink-faint tabular-nums">
              {option.detail}
            </span>
          )}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
