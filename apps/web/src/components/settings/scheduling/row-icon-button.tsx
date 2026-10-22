import { Button } from "@avazal/ui/components/button";
import type { ReactNode } from "react";

export function RowIconButton({
  children,
  label,
  onClick,
}: {
  readonly children: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <Button
      aria-label={label}
      className="size-5 rounded-xs text-ink-subtle"
      onClick={onClick}
      size="mail-icon"
      type="button"
      variant="ghost"
    >
      {children}
    </Button>
  );
}

export function RowIconSlot() {
  return <span aria-hidden className="w-5 shrink-0" />;
}
