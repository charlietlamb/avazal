import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { ComponentProps, ReactNode } from "react";

export function PickerTrigger({
  className,
  hint,
  icon,
  label,
  ...props
}: Omit<ComponentProps<typeof Button>, "children" | "variant"> & {
  readonly hint?: string;
  readonly icon?: ReactNode;
  readonly label: string;
}) {
  return (
    <Button
      className={cn("w-full justify-start px-2.5 text-label", className)}
      variant="outline"
      {...props}
    >
      {icon}
      <span className="truncate font-normal text-ink">{label}</span>
      {hint === undefined ? null : (
        <span className="truncate font-normal text-ink-faint text-xs">
          {hint}
        </span>
      )}
      <CaretDownIcon aria-hidden="true" className="ml-auto text-ink-faint" />
    </Button>
  );
}
