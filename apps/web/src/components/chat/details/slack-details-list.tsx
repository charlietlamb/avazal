import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

const SKELETON_ROWS = 3;
const PLACEHOLDERS = Array.from({ length: SKELETON_ROWS }, () => null);

interface SlackDetailsListProps<Item> {
  readonly children: (item: Item | null, index: number) => ReactNode;
  readonly empty: ReactNode;
  readonly failed: string;
  readonly label: string;
  readonly query: Pick<UseQueryResult<readonly Item[]>, "data" | "error">;
}

/* Skeleton rows render the real row with no item, so data arriving never moves anything. */
export function SlackDetailsList<Item>({
  children,
  empty,
  failed,
  label,
  query,
}: SlackDetailsListProps<Item>) {
  if (query.error) {
    return (
      <List aria-label={label}>
        <List.Empty>
          <EmptyState.Content>
            <EmptyState.Title>{failed}</EmptyState.Title>
            <EmptyState.Description>
              Slack didn't answer. Reopen this tab to try again.
            </EmptyState.Description>
          </EmptyState.Content>
        </List.Empty>
      </List>
    );
  }
  if (query.data === undefined) {
    return (
      <List.Skeleton className="pt-3 pb-4" label={`Loading ${label}`}>
        {PLACEHOLDERS.map((item, index) => children(item, index))}
      </List.Skeleton>
    );
  }
  if (query.data.length === 0) {
    return <List aria-label={label}>{empty}</List>;
  }
  return (
    <List aria-label={label} className="pt-3 pb-4">
      {query.data.map((item, index) => children(item, index))}
    </List>
  );
}
