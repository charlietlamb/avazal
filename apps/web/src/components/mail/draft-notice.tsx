import { Button } from "@avazal/ui/components/button";
import type { ReactNode } from "react";

export function DraftNotice({
  action,
  children,
  onAction,
}: {
  readonly action?: string;
  readonly children: ReactNode;
  readonly onAction?: () => void;
}) {
  return (
    <div className="flex min-h-[52px] shrink-0 items-center justify-between gap-3 rounded-[10px] bg-raised py-2 pr-2.5 pl-4 shadow-card">
      <p aria-live="polite" className="text-[13px] text-ink-muted leading-4">
        {children}
      </p>
      {action && onAction ? (
        <Button onClick={onAction} size="mail" variant="line">
          {action}
        </Button>
      ) : null}
    </div>
  );
}
