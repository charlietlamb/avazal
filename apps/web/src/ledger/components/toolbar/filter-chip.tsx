import { cn } from "@avazal/ui/lib/utils";
import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { ReactNode } from "react";
import { Button } from "@/ledger/components/controls/button";
import type { ButtonVariant } from "@/ledger/components/controls/button-styles";
import { Menu } from "@/ledger/components/menu/menu";
import { MENU_ROW } from "@/ledger/components/menu/menu-row";

export interface FilterOption<Value extends string> {
  readonly icon?: ReactNode;
  readonly label: string;
  readonly value: Value;
}

function FilterIcon({
  icon,
  className = "contents",
}: {
  readonly icon?: ReactNode;
  readonly className?: string;
}) {
  return (
    <span aria-hidden="true" className={className} data-slot="filter-icon">
      {icon}
    </span>
  );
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
  const iconSlot = options.some((option) => option.icon);
  return (
    <Menu>
      <Menu.Trigger
        render={
          <Button className={className} variant={variant}>
            {label}
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <FilterIcon icon={selected?.icon} />
              {selected?.label}
            </span>
            {children}
          </Button>
        }
      />
      <Menu.Popup
        align="start"
        className="flex flex-col shadow-[inset_0_0_0_0.5px_var(--color-edge),0_12px_32px_#00000066]"
      >
        <BaseMenu.RadioGroup
          onValueChange={(next) => onValueChange(next as Value)}
          value={value}
        >
          {options.map((option) => (
            <BaseMenu.RadioItem
              className={cn(
                MENU_ROW,
                "data-checked:font-medium data-checked:text-ink"
              )}
              key={option.value}
              value={option.value}
            >
              {iconSlot && (
                <FilterIcon
                  className="flex w-4 shrink-0 justify-center"
                  icon={option.icon}
                />
              )}
              {option.label}
            </BaseMenu.RadioItem>
          ))}
        </BaseMenu.RadioGroup>
      </Menu.Popup>
    </Menu>
  );
}
