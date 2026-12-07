import { Kbd } from "@avazal/ui/components/kbd";
import { useShortcut } from "@avazal/ui/hooks/keyboard/use-shortcut";
import type { ReactNode } from "react";
import { Button } from "@/ledger/components/controls/button";

export function EnterButton({
  children,
  disabled = false,
  onClick,
}: {
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}) {
  useShortcut("enter", { disabled, onTrigger: onClick });
  return (
    <Button
      className="h-8 gap-2.5 pr-2.5 pl-3.5"
      disabled={disabled}
      onClick={onClick}
      variant="primary"
    >
      {children}
      <Kbd aria-hidden variant="brand-tile">
        ↵
      </Kbd>
    </Button>
  );
}
