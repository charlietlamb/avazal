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
  return (
    <ChatDirectoryContext
      value={
        members.length === 0
          ? directory
          : {
              ...directory,
              members: new Map([
                ...members.map(
                  (member) => [member.externalId, member] as const
                ),
                ...directory.members,
              ]),
            }
      }
    >
      {children}
    </ChatDirectoryContext>
  );
}
