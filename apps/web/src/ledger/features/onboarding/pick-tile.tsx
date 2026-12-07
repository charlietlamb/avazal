import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { DoneCheck } from "@/ledger/features/onboarding/done-check";
import {
  TILE,
  TILE_IDLE,
  TILE_PICKED,
} from "@/ledger/features/onboarding/tile-styles";

export function PickTile({
  picked,
  card = false,
  className,
  children,
  ...props
}: Omit<ComponentProps<"button">, "type"> & {
  readonly picked: boolean;
  readonly card?: boolean;
}) {
  return (
    <button
      aria-pressed={picked}
      className={cn(TILE, picked ? TILE_PICKED : TILE_IDLE, className)}
      type="button"
      {...props}
    >
      {children}
      <span
        className={cn(
          "absolute flex items-center justify-center",
          card ? "top-3.5 right-3.5 size-5 rounded-lg" : "top-2.5 right-2.5",
          card && !picked && "ring-1 ring-line-strong ring-inset"
        )}
      >
        {picked ? <DoneCheck /> : null}
      </span>
    </button>
  );
}
