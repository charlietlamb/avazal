import type { Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { pinsQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MessageItem } from "@/components/chat/message-item";
import { SurfaceEmpty } from "@/components/chat/surfaces/surface-empty";
import { SurfaceOff } from "@/components/chat/surfaces/surface-off";
import { WithMembers } from "@/components/chat/surfaces/with-members";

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
      <SurfaceOff
        link={null}
        reason={
          rejectionReason(pins.error) ??
          "Pinned messages can't be read from this workspace."
        }
        title="Pins aren't available here"
        to={conversation.id}
      />
    );
  }
  if (pins.data?.messages.length === 0) {
    return (
      <SurfaceEmpty
        description="Pin a message from its menu and it shows up here."
        title="No pinned messages"
      />
    );
  }
  return (
    <WithMembers members={pins.data?.members ?? []}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4 [scrollbar-gutter:stable]">
        {(pins.data?.messages ?? []).map((message) => (
          <MessageItem inset="card" key={message.id} message={message} />
        ))}
      </div>
    </WithMembers>
  );
}
