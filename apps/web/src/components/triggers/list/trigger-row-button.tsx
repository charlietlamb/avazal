import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function TriggerRowButton({
  children,
  label,
  onClick,
}: {
  readonly children: ReactNode;
  readonly label?: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      className={cn(
        buttonVariants({ variant: "hairline", size: "compact-sm" }),
        "relative z-1 shrink-0 gap-1.5"
      )}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}
