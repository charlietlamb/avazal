import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { LightningIcon } from "@phosphor-icons/react";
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
      <HeaderBar className="gap-2 border-border-subtle" size="lg">
        <LightningIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-icon"
          weight="bold"
        />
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
