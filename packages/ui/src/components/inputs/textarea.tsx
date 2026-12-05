import { fieldVariants, INSET_FIELD } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import type * as React from "react";

const TEXTAREA_VARIANTS = {
  default: cn(
    fieldVariants(),
    "field-sizing-content h-auto min-h-24 resize-none py-2 leading-5"
  ),
  composer:
    "field-sizing-content w-full resize-none bg-transparent outline-none placeholder:text-ink-subtle",
  inset: cn(
    INSET_FIELD,
    "resize-none px-2.5 py-1.5 text-ink text-label outline-none"
  ),
} as const;

export function Textarea({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"textarea"> & {
  readonly variant?: keyof typeof TEXTAREA_VARIANTS;
}) {
  return (
    <textarea
      className={cn(TEXTAREA_VARIANTS[variant], className)}
      {...props}
    />
  );
}
