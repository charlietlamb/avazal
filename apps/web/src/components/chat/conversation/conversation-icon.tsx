import type { Conversation } from "@avazal/schema/chat/chat";
import type { SVGProps } from "react";
import { HashIcon, LockIcon, SharedIcon } from "@/components/chat/chat-icons";

export function ConversationIcon({
  conversation,
  ...props
}: SVGProps<SVGSVGElement> & { readonly conversation: Conversation }) {
  if (conversation.shared !== "none") {
    return <SharedIcon {...props} />;
  }
  return conversation.kind === "private" ? (
    <LockIcon {...props} />
  ) : (
    <HashIcon {...props} />
  );
}
