import { LabelledField } from "@avazal/ui/components/form/labelled-field";
import {
  Select,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@avazal/ui/components/ui/select/select";
import { SelectContent } from "@avazal/ui/components/ui/select/select-content";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function LabelledSelect({
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  className,
  id,
  label,
  onChange,
  options,
  placeholder,
  size,
  triggerClassName,
  value,
}: {
  readonly "aria-describedby"?: string;
  readonly "aria-invalid"?: boolean;
  readonly className?: string;
  readonly id: string;
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly options: readonly {
    readonly label: ReactNode;
    readonly value: string;
  }[];
  readonly placeholder?: string;
  readonly size?: "sm" | "default" | "lg";
  readonly triggerClassName?: string;
  readonly value: string;
}) {
  return (
    <LabelledField className={className} htmlFor={id} label={label}>
      <Select
        items={options}
        onValueChange={(next) => onChange(String(next ?? ""))}
        value={value}
      >
        <SelectTrigger
          aria-describedby={describedBy}
          aria-invalid={invalid}
          className={cn("w-full min-w-0 px-3 font-normal", triggerClassName)}
          id={id}
          size={size}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </LabelledField>
  );
}
