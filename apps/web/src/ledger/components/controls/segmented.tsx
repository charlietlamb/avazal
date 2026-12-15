import { RadioGroup } from "@avazal/ui/components/inputs/radio-group";
import { cn } from "@avazal/ui/lib/utils";
import { Radio } from "@base-ui/react/radio";

import type { Ref } from "react";

export interface SegmentedOption<T extends string> {
  readonly detail?: string;
  readonly disabled?: boolean;
  readonly hint?: string;
  readonly label: string;
  readonly ref?: Ref<HTMLSpanElement>;
  readonly value: T;
}

const SIZES = {
  sm: {
    group: "rounded-compact",
    radio:
      "h-6 min-w-13 shrink-0 gap-1.5 rounded-[5px] px-2.5 font-medium text-ink-muted text-xs/4 data-checked:bg-raised data-checked:shadow-[0_0_0_0.5px_#FFFFFF1A,0_1px_2px_#00000066]",
  },
  md: {
    group: "h-8 gap-0.5 rounded-md p-0.75",
    radio:
      "min-w-0 flex-1 gap-1.5 rounded-control font-medium text-ink-faint text-xs/4 transition-colors duration-control hover:text-ink-body data-checked:bg-control data-checked:shadow-(--shadow-control) dark:data-checked:bg-alpha-8 dark:data-checked:shadow-none",
  },
} as const;

export function Segmented<T extends string>({
  className,
  options,
  readOnly,
  size = "sm",
  value,
  onValueChange,
  "aria-label": label,
}: {
  readonly "aria-label": string;
  readonly className?: string;
  readonly onValueChange: (value: T) => void;
  readonly options: readonly SegmentedOption<T>[];
  readonly readOnly?: boolean;
  readonly size?: keyof typeof SIZES;
  readonly value: T;
}) {
  return (
    <RadioGroup
      aria-label={label}
      className={cn("flex bg-alpha-4 p-0.5", SIZES[size].group, className)}
      onValueChange={(next) => onValueChange(next as T)}
      readOnly={readOnly}
      value={value}
    >
      {options.map((option) => (
        <Radio.Root
          aria-description={option.hint}
          className={cn(
            "flex cursor-default items-center justify-center outline-none focus-visible:inset-ring focus-visible:inset-ring-ink-muted data-readonly:pointer-events-none data-checked:text-ink data-disabled:opacity-50",
            SIZES[size].radio
          )}
          disabled={option.disabled}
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
