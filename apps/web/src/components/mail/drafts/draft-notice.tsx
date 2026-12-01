import { Button } from "@avazal/ui/components/buttons/button";
import type { ReactNode } from "react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";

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
    <section aria-label="Draft" className={COMPOSER_CARD}>
      <div className="flex h-9 items-center gap-2 pr-2 pl-3.5">
        <p
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4"
        >
          {children}
        </p>
        {action && onAction ? (
          <Button
            className="shrink-0 px-2 font-medium text-ink-muted"
            onClick={onAction}
            size="mail-sm"
            variant="ghost"
          >
            {action}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
