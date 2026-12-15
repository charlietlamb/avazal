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
    <button
      className={ledgerButtonClass(variant, className)}
      type={type}
      {...props}
    />
  );
}
