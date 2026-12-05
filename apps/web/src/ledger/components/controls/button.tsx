import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import {
  BUTTON_BASE,
  BUTTON_VARIANT,
  type ButtonVariant,
} from "@/ledger/components/controls/button-styles";

export function Button({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { readonly variant: ButtonVariant }) {
  return (
    <button
      className={cn(BUTTON_BASE, BUTTON_VARIANT[variant], className)}
      type={type}
      {...props}
    />
  );
}
