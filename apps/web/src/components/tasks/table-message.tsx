import { Button } from "@avazal/ui/components/button";
import { EmptyState } from "@avazal/ui/components/empty-state";

export function TableMessage({
  action,
  description,
  title,
}: {
  readonly action?: { readonly label: string; readonly run: () => void };
  readonly description: string;
  readonly title: string;
}) {
  return (
    <EmptyState className="w-full" data-design="todo-empty" variant="table">
      <EmptyState.Title>{title}</EmptyState.Title>
      {description === "" ? null : (
        <EmptyState.Description>{description}</EmptyState.Description>
      )}
      {action === undefined ? null : (
        <EmptyState.Actions>
          <Button onClick={action.run} size="mail" variant="line">
            {action.label}
          </Button>
        </EmptyState.Actions>
      )}
    </EmptyState>
  );
}
