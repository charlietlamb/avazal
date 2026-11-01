import type { ConversationId } from "@avazal/schema/chat-ids";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { InfoIcon } from "@/components/chat/chat-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";

export function TasksUnavailable({ to }: { readonly to: ConversationId }) {
  return (
    <EmptyState variant="surface">
      <EmptyState.Icon>
        <InfoIcon />
      </EmptyState.Icon>
      <EmptyState.Title>Lists aren't available here</EmptyState.Title>
      <EmptyState.Description>
        This list can't be read from Avazal yet.
      </EmptyState.Description>
      <EmptyState.Actions>
        <SurfaceLinkOut to={to} />
      </EmptyState.Actions>
    </EmptyState>
  );
}
