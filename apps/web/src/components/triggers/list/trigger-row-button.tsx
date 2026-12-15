import { Button } from "@avazal/ui/components/buttons/button";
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
    <Button
      aria-label={label}
      className="relative z-1 shrink-0 gap-1.5"
      onClick={onClick}
      size="compact-sm"
      type="button"
      variant="hairline"
    >
      {children}
    </Button>
  );
}
