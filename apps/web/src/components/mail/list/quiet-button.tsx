import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function QuietButton({
  className,
  size = "mail",
  ...props
}: Omit<ComponentProps<typeof Button>, "variant">) {
  return (
    <Button
      className={cn(
        "gap-1.5 rounded-control font-medium text-ink shadow-toast-edge hover:bg-alpha-4",
        className
      )}
      size={size}
      variant="quiet"
      {...props}
    />
  );
}
