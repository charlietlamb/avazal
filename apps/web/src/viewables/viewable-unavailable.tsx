import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { LockSimpleIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

const LOCK_ICON = <LockSimpleIcon />;

export function ViewableUnavailable({
  children,
  icon = LOCK_ICON,
  title,
}: {
  readonly children: ReactNode;
  readonly icon?: ReactNode;
  readonly title: string;
}) {
  return (
    <div
      className="flex min-h-0 flex-1 items-center justify-center bg-panel px-10 pb-11"
      data-viewable="unavailable"
    >
      <EmptyState variant="pane">
        <EmptyState.Icon>{icon}</EmptyState.Icon>
        <EmptyState.Title>{title}</EmptyState.Title>
        <EmptyState.Description>{children}</EmptyState.Description>
      </EmptyState>
    </div>
  );
}
