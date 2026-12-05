import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { FIELD, FIELD_LABEL } from "@/components/chat/field-styles";

export function ChatTextField({
  boxClassName,
  className,
  id,
  label,
  onValue,
  ...input
}: Omit<ComponentProps<"input">, "id" | "onChange" | "size"> & {
  readonly boxClassName: string;
  readonly id: string;
  readonly label: string;
  readonly onValue: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className={FIELD_LABEL} htmlFor={id}>
        {label}
      </label>
      <div className={cn(FIELD, "flex items-center", boxClassName)}>
        <Input
          className={cn("leading-4", className)}
          id={id}
          onChange={(event) => onValue(event.target.value)}
          variant="inline"
          {...input}
        />
      </div>
    </div>
  );
}
