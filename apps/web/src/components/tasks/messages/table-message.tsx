import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

export function TableMessage({
  action,
  description,
  title,
}: {
  readonly action?: ReactNode;
  readonly description?: string;
  readonly title: string;
}) {
  return (
    <EmptyState className="w-full" data-design="todo-empty" variant="table">
      <EmptyState.Title>{title}</EmptyState.Title>
      {description === undefined ? null : (
        <EmptyState.Description>{description}</EmptyState.Description>
      )}
      {action === undefined ? null : (
        <EmptyState.Actions>{action}</EmptyState.Actions>
      )}
    </EmptyState>
  );
}
