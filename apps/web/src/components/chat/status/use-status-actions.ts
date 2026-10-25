import type { MemberStatus } from "@avazal/schema/chat";
import type { ProfileRequest } from "@avazal/schema/chat-api";
import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useMeMutation } from "@/components/chat/status/use-my-profile";

const requireWorkspace = (workspaceId: ChatWorkspaceId | null) => {
  if (workspaceId === null) {
    throw new Error("No chat workspace");
  }
  return workspaceId;
};

export const useStatusActions = () => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  const status = useMeMutation(
    (next: MemberStatus | null) =>
      backend.setMyStatus(
        requireWorkspace(workspaceId),
        next ?? { emoji: null, text: "", expiresAt: null }
      ),
    "Couldn't update your status"
  );
  const dnd = useMeMutation(
    (until: Date | null) =>
      backend.setMyDnd(requireWorkspace(workspaceId), { until }),
    "Couldn't change notifications"
  );
  const presence = useMeMutation(
    (away: boolean) =>
      backend.setMyPresence(requireWorkspace(workspaceId), {
        state: away ? "away" : "auto",
      }),
    "Couldn't change your presence"
  );
  const profile = useMeMutation(
    (body: ProfileRequest) =>
      backend.setMyProfile(requireWorkspace(workspaceId), body),
    "Couldn't save your profile"
  );
  return { dnd, presence, profile, status };
};
