import type { Conversation } from "@avazal/schema/chat";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { List } from "@avazal/ui/components/list";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { pinsQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PinIcon } from "@/components/chat/chat-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { WithMembers } from "@/components/chat/surfaces/with-members";
import { PinRow } from "@/components/chat/tabs/pin-row";

export function PinsPanel({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const enabled = capabilities?.pins === true;
  const pins = useQuery(
    pinsQuery(backend, workspaceId, conversation.id, enabled)
  );
  if (!enabled || (pins.isError && pins.data === undefined)) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Icon>
          <PinIcon />
        </EmptyState.Icon>
        <EmptyState.Title>Pins aren't available here</EmptyState.Title>
        <EmptyState.Description>
          {rejectionReason(pins.error) ??
            "Pinned messages can't be read from this workspace."}
        </EmptyState.Description>
        <EmptyState.Actions>
          <SurfaceLinkOut to={conversation.id} />
        </EmptyState.Actions>
      </EmptyState>
    );
  }
  const messages = pins.data?.messages ?? [];
  if (pins.data !== undefined && messages.length === 0) {
    return (
      <EmptyState variant="surface">
        <EmptyState.Icon>
          <PinIcon />
        </EmptyState.Icon>
        <EmptyState.Title>No pinned messages</EmptyState.Title>
        <EmptyState.Description>
          Pin a message from its More menu to keep it here.
        </EmptyState.Description>
      </EmptyState>
    );
  }
  return (
    <WithMembers members={pins.data?.members ?? []}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-1 pb-3 [scrollbar-gutter:stable]">
        <List>
          <List.Group label={`${messages.length} pinned`}>
            {messages.map((message) => (
              <PinRow key={message.id} message={message} />
            ))}
          </List.Group>
        </List>
      </div>
    </WithMembers>
  );
}
