import { Button } from "@avazal/ui/components/button";
import type { ReactNode } from "react";
import { ThreadBar } from "@/components/mail/thread-bar";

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
    <ThreadBar>
      <p aria-live="polite" className="text-[13px] text-ink-muted leading-4">
        {children}
      </p>
      {action && onAction ? (
        <Button onClick={onAction} size="mail" variant="line">
          {action}
        </Button>
      ) : null}
    </ThreadBar>
  );
}
