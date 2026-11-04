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
  readonly action: ReactNode | null;
  readonly description: string;
  readonly icon: ReactNode;
  readonly onAction?: () => void;
  readonly title: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-6 pb-30">
      <EmptyState data-design="todo-empty" variant="sheet">
        <EmptyState.Icon>{icon}</EmptyState.Icon>
        <EmptyState.Title>{title}</EmptyState.Title>
        {description === "" ? null : (
          <EmptyState.Description>{description}</EmptyState.Description>
        )}
        {action === null ? null : (
          <EmptyState.Actions>
            {typeof action === "string" ? (
              <Button onClick={onAction} size="mail" variant="line">
                {action}
              </Button>
            ) : (
              action
            )}
          </EmptyState.Actions>
        )}
      </EmptyState>
    </div>
  );
}
