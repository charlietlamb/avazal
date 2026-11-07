import type { Member } from "@avazal/schema/chat/chat";
import type { ReactNode } from "react";
import {
  ChatDirectoryContext,
  useChatDirectory,
} from "@/components/chat/shell/chat-context";

export function WithMembers({
  children,
  members,
}: {
  readonly children: ReactNode;
  readonly members: readonly Member[];
}) {
  const directory = useChatDirectory();
  if (members.length === 0) {
    return children;
  }
  return (
    <ChatDirectoryContext
      value={{
        ...directory,
        members: new Map([
          ...members.map((member) => [member.externalId, member] as const),
          ...directory.members,
        ]),
      }}
    >
      {children}
    </ChatDirectoryContext>
  );
}
