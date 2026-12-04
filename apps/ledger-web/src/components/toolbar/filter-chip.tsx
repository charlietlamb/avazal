import { Menu } from "@base-ui/react/menu";
import type { ReactNode } from "react";
import { Button } from "@/components/controls/button";
import type { ButtonVariant } from "@/components/controls/button-styles";

export interface FilterOption<Value extends string> {
  readonly label: string;
  readonly value: Value;
}

export function FilterChip<Value extends string>({
  label,
  value,
  options,
  onValueChange,
  variant = "chip",
  className,
  children,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
  readonly label?: string;
  readonly value: Value;
  readonly options: readonly FilterOption<Value>[];
  readonly onValueChange: (value: Value) => void;
  readonly variant?: ButtonVariant;
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <Menu.Root>
      <Menu.Trigger
        render={
          <Button className={className} variant={variant}>
            {label}
            <span className="font-medium text-ink">{selected?.label}</span>
            {children}
          </Button>
        }
      />
      <Menu.Portal>
        <Menu.Positioner align="start" sideOffset={4}>
          <Menu.Popup className="flex min-w-36 flex-col rounded-[10px] bg-menu p-1 shadow-[inset_0_0_0_0.5px_var(--color-edge),0_12px_32px_#00000066] outline-none">
            <Menu.RadioGroup
              onValueChange={(next) => onValueChange(next as Value)}
              value={value}
            >
              {options.map((option) => (
                <Menu.RadioItem
                  className="flex h-7 cursor-default items-center rounded-md px-2 text-ink-menu text-label/4.5 outline-none data-highlighted:bg-menu-selected data-[checked]:font-medium data-[checked]:text-ink"
                  key={option.value}
                  value={option.value}
                >
                  {option.label}
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
