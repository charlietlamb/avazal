import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import type { ReactNode } from "react";

export function ListEmpty({
  description,
  icon,
  title,
}: {
  readonly description: ReactNode;
  readonly icon?: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <EmptyState variant="list">
      {icon === undefined ? null : <EmptyState.Icon>{icon}</EmptyState.Icon>}
      <EmptyState.Content>
        <EmptyState.Title>{title}</EmptyState.Title>
        <EmptyState.Description>{description}</EmptyState.Description>
      </EmptyState.Content>
    </EmptyState>
  );
}
