import { Button } from "@avazal/ui/components/buttons/button";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { AgentsIcon } from "@/components/icons/agents-icon";

export function AgentsEmpty({
  connected,
  onNewRun,
}: {
  readonly connected: boolean;
  readonly onNewRun: () => void;
}) {
  return (
    <EmptyState variant="surface">
      <EmptyState.Icon>
        <AgentsIcon className="size-5" />
      </EmptyState.Icon>
      <EmptyState.Title>
        {connected ? "Start a run" : "Connect a coding agent"}
      </EmptyState.Title>
      <EmptyState.Description>
        {connected
          ? "Hand a task to Devin, Capy or Claude and follow it here."
          : "Add a Devin, Capy or Claude key to hand tasks off from Avazal."}
      </EmptyState.Description>
      <EmptyState.Actions>
        {connected ? (
          <Button onClick={onNewRun} size="sm" variant="soft">
            Start a run
          </Button>
        ) : (
          <Link
            className={buttonVariants({ size: "sm", variant: "soft" })}
            to="/settings/coding-agents"
          >
            Connect an agent
          </Link>
        )}
      </EmptyState.Actions>
    </EmptyState>
  );
}
