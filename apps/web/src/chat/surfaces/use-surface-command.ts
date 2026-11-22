import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { SurfaceCreate } from "@avazal/schema/chat/surfaces";
import { useState } from "react";
import { surfaceCommandOf } from "@/chat/surfaces/surface-command";
import { useCreateSurface } from "@/chat/surfaces/use-create-surface";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useSurfaceCommand(
  conversation: Conversation,
  threadRootId: ExternalId | null
) {
  const { capabilities } = useChatDirectory();
  const create = useCreateSurface(conversation);
  const [request, setRequest] = useState<SurfaceCreate | null>(null);
  const enabled = threadRootId === null && capabilities?.canvases === true;
  const parse = (content: RichText) =>
    enabled ? surfaceCommandOf(content) : null;
  return {
    enabled,
    request,
    changed: (content: RichText) => setRequest(parse(content)),
    submit: (content: RichText, restore: (content: RichText) => void) => {
      const parsed = parse(content);
      if (parsed === null) {
        return false;
      }
      setRequest(null);
      create.mutate(parsed, { onError: () => restore(content) });
      return true;
    },
  };
}
