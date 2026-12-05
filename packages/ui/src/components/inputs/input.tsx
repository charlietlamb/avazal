import { fieldVariants, INLINE_FIELD, INSET_FIELD } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import { Input as InputPrimitive } from "@base-ui/react/input";
import type { VariantProps } from "class-variance-authority";
import type * as React from "react";

const INPUT_VARIANTS = {
  inline: INLINE_FIELD,
  inset: INSET_FIELD,
} as const;

export function Input({
  className,
  size,
  variant = "default",
  ...props
}: Omit<React.ComponentProps<typeof InputPrimitive>, "size"> &
  VariantProps<typeof fieldVariants> & {
    readonly variant?: "default" | keyof typeof INPUT_VARIANTS;
  }) {
  return (
    <InputPrimitive
      className={cn(
        variant === "default"
          ? fieldVariants({ size })
          : INPUT_VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
}
