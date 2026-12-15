import { Button as UiButton } from "@avazal/ui/components/buttons/button";
import type { ComponentProps } from "react";
import {
  type ButtonVariant,
  ledgerButtonClass,
} from "@/ledger/components/controls/button-styles";

export function Button({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { readonly variant: ButtonVariant }) {
  return (
    <UiButton
      className={ledgerButtonClass(variant, className)}
      size={null}
      type={type}
      variant={null}
      {...props}
    />
  );
}
