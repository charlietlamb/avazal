import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import type { ReactNode } from "react";

export function TriggersFrame({
  actions,
  children,
  title,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <HeaderBar className="border-border-subtle" size="lg">
        <HeaderBar.Title className="flex min-w-0 items-center gap-2">
          {title}
        </HeaderBar.Title>
        {actions === undefined ? null : (
          <HeaderBar.Actions className="ml-auto">{actions}</HeaderBar.Actions>
        )}
      </HeaderBar>
      {children}
    </div>
  );
}
