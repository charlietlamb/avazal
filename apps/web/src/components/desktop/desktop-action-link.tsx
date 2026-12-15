import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function DesktopActionLink({
  className,
  variant,
  ...props
}: ComponentProps<"a"> & { readonly variant?: "default" | "glass" }) {
  return (
    <a
      className={cn(buttonVariants({ size: "xl", variant }), className)}
      {...props}
    />
  );
}
