import { KEY_AGENT_NAMES } from "@avazal/schema/agents/runs/routes";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { TerminalIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";

export function AgentsEmpty() {
  return (
    <EmptyState variant="surface">
      <EmptyState.Art>
        <TerminalIcon weight="bold" />
      </EmptyState.Art>
      <EmptyState.Title>Connect a coding agent</EmptyState.Title>
      <EmptyState.Description>
        Add a {KEY_AGENT_NAMES} key or share a folder from the desktop app to
        hand tasks off from Avazal.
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
