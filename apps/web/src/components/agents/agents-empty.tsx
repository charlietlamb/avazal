import { KEY_HARNESS_NAMES } from "@avazal/schema/agents/runs/catalog";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { AgentsIcon } from "@/components/icons/agents-icon";

export function AgentsEmpty() {
  return (
    <EmptyState variant="surface">
      <EmptyState.Icon>
        <AgentsIcon className="size-5" />
      </EmptyState.Icon>
      <EmptyState.Title>Connect a coding agent</EmptyState.Title>
      <EmptyState.Description>
        Add a {KEY_HARNESS_NAMES} key to hand tasks off from Avazal.
      </EmptyState.Description>
      <EmptyState.Actions>
        <Link
          className={buttonVariants({ size: "sm", variant: "soft" })}
          to="/settings/coding-agents"
        >
          Connect an agent
        </Link>
      </EmptyState.Actions>
    </EmptyState>
  );
}
