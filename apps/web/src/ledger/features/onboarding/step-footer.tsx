import { liftToastsAbove } from "@avazal/ui/lib/notifications/toast-host";
import type { ReactNode } from "react";

export const FOOTER_GHOST = "h-8 px-3 text-ink-secondary";

export function StepFooter({
  children,
  actions,
}: {
  readonly children?: ReactNode;
  readonly actions: ReactNode;
}) {
  return (
    <footer
      className="flex items-center gap-3 border-border-subtle border-t py-4 pr-5 pl-8"
      ref={liftToastsAbove}
    >
      <div className="flex min-w-0 grow items-center gap-2 text-label">
        {children}
      </div>
      {actions}
    </footer>
  );
}
