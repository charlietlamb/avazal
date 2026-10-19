import { fieldVariants } from "@avazal/ui/lib/field";
import { cn } from "@avazal/ui/lib/utils";
import type * as React from "react";

export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        fieldVariants(),
        "field-sizing-content h-auto min-h-24 resize-none py-2 leading-5",
        className
      )}
      {...props}
    />
  );
}
