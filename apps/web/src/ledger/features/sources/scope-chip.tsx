import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export const CHIP_BASE =
  "flex h-6 shrink-0 cursor-default items-center gap-1.5 rounded-md px-2 text-xs/4 outline-none focus-visible:shadow-[0_0_0_1px_var(--color-ink)]";

export const CHIP_ON = "bg-selected font-medium text-ink";

export const CHIP_OFF =
  "text-ink-muted shadow-[inset_0_0_0_1px_var(--color-border)] hover:bg-alpha-4";

export function ScopeChip({
  pressed,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & { readonly pressed: boolean }) {
  return (
    <button
      aria-pressed={pressed}
      className={cn(CHIP_BASE, pressed ? CHIP_ON : CHIP_OFF, className)}
      type="button"
      {...props}
    />
  );
}
