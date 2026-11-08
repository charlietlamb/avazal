import type { Member } from "@avazal/schema/chat/chat";
import { useEffect } from "react";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { memberResolverFor } from "@/chat/directory/member-resolver";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function useMember(memberId: string): Member | undefined {
  const backend = useDirectoryBackend();
  const { members, workspaceId } = useChatDirectory();
  const member = members.get(memberId);
  const missing = member === undefined;
  useEffect(() => {
    if (missing && workspaceId !== null) {
      memberResolverFor(backend)(workspaceId, memberId);
    }
  }, [backend, memberId, missing, workspaceId]);
  return member;
}
