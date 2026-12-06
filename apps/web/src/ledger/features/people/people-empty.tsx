import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/ledger/components/controls/button";

export function PeopleEmpty({ q }: { readonly q: string | undefined }) {
  const navigate = useNavigate({ from: "/people/" });
  return (
    <EmptyState variant="list">
      <EmptyState.Title>
        {q ? "No people match this search" : "No people yet"}
      </EmptyState.Title>
      {q ? (
        <EmptyState.Actions>
          <Button
            onClick={() => navigate({ search: {}, replace: true })}
            variant="outline"
          >
            Clear search
          </Button>
        </EmptyState.Actions>
      ) : null}
    </EmptyState>
  );
}
