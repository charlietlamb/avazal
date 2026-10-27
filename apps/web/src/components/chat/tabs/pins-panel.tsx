import type { Conversation } from "@avazal/schema/chat";
import { useQuery } from "@tanstack/react-query";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { pinsQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PinIcon } from "@/components/chat/chat-icons";
import { MessageItem } from "@/components/chat/message-item";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { SurfaceState } from "@/components/chat/surfaces/surface-state";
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
      <SurfaceState
        action={<SurfaceLinkOut to={conversation.id} />}
        description={
          rejectionReason(pins.error) ??
          "Pinned messages can't be read from this workspace."
        }
        icon={<PinIcon />}
        title="Pins aren't available here"
      />
    );
  }
  if (pins.data?.messages.length === 0) {
    return (
      <SurfaceState
        description="Pin a message from its More menu to keep it here."
        icon={<PinIcon />}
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
