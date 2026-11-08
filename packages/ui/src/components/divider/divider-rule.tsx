import {
  DIVIDER_VARIANT,
  DividerContext,
} from "@avazal/ui/lib/styles/divider-styles";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, use } from "react";

export function DividerRule({ className, ...props }: ComponentProps<"span">) {
  const variant = use(DividerContext);
  return (
    <span
      className={cn("h-px flex-1", DIVIDER_VARIANT[variant].rule, className)}
      {...props}
    />
  );
}
