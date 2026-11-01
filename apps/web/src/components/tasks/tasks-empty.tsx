import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";
import type { ReactNode } from "react";

export function TasksEmpty({
  action,
  description,
  icon,
  onAction,
  title,
}: {
  readonly action: string | null;
  readonly description: string;
  readonly icon: ReactNode;
  readonly onAction: () => void;
  readonly title: string;
}) {
  return (
    <EmptyState variant="surface">
      <EmptyState.Icon>{icon}</EmptyState.Icon>
      <EmptyState.Title>{title}</EmptyState.Title>
      <EmptyState.Description>{description}</EmptyState.Description>
      {action === null ? null : (
        <EmptyState.Actions>
          <Button onClick={onAction} size="mail" variant="line">
            {action}
          </Button>
        </EmptyState.Actions>
      )}
    </EmptyState>
  );
}
