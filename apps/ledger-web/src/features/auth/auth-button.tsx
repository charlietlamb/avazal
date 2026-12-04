import type { ComponentProps } from "react";
import type { ButtonVariant } from "@/components/controls/button-styles";
import { authButtonClass } from "@/features/auth/auth-button-class";

export function AuthButton({
  variant,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { readonly variant: ButtonVariant }) {
  return (
    <button
      className={authButtonClass(variant, className)}
      type={type}
      {...props}
    />
  );
}
