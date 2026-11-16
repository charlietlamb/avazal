import type { Delivery } from "@avazal/schema/agents/runs/harness";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react";
import { DELIVERY_LABEL } from "@/agents/run-format";

export function DeliveryMenu({
  onChange,
  options,
  value,
}: {
  readonly onChange: (delivery: Delivery) => void;
  readonly options: readonly Delivery[];
  readonly value: Delivery;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Delivery: ${DELIVERY_LABEL[value].name}`}
        className={cn(
          "flex h-6 w-5.5 items-center justify-center rounded-r-sm outline-none hover:bg-primary-foreground/8 data-popup-open:bg-primary-foreground/12",
          FOCUS_RING
        )}
      >
        <CaretDownIcon aria-hidden="true" className="size-2.5" weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60" side="top">
        {options.map((option) => (
          <DropdownMenuItem
            className="h-auto items-start py-1.5"
            key={option}
            onClick={() => onChange(option)}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-ink leading-4">
                {DELIVERY_LABEL[option].name}
              </span>
              <span className="text-2xs text-ink-faint leading-3.5">
                {DELIVERY_LABEL[option].note}
              </span>
            </span>
            <CheckIcon
              aria-hidden="true"
              className={cn(
                "mt-0.5 size-3 text-ink",
                option !== value && "invisible"
              )}
              weight="bold"
            />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
