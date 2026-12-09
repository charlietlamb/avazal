import type { ProfileRequest } from "@avazal/schema/chat/api/people";
import type { MemberStatus } from "@avazal/schema/chat/chat";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import { useDirectoryBackend } from "@/chat/directory/directory-backend";
import { ChatWorkspaceRequired } from "@/chat/workspace/chat-workspace-required";
import type { ChatFailureReport } from "@/components/chat/feedback/chat-toasts";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useMeMutation } from "@/components/chat/status/use-my-profile";

const requireWorkspace = (workspaceId: ChatWorkspaceId | null) => {
  if (workspaceId === null) {
    throw new ChatWorkspaceRequired("UpdateProfile");
  }
  return workspaceId;
};

export const useStatusMutation = (report: ChatFailureReport) => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useMeMutation(
    (next: MemberStatus | null) =>
      backend.setMyStatus(
        requireWorkspace(workspaceId),
        next ?? { emoji: null, text: "", expiresAt: null }
      ),
    "Couldn't update your status",
    report
  );
};

const useDndMutation = () => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useMeMutation(
    (until: Date | null) =>
      backend.setMyDnd(requireWorkspace(workspaceId), { until }),
    "Couldn't change notifications",
    "toast"
  );
};

const usePresenceMutation = () => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useMeMutation(
    (away: boolean) =>
      backend.setMyPresence(requireWorkspace(workspaceId), {
        state: away ? "away" : "auto",
      }),
    "Couldn't change your presence",
    "toast"
  );
};

export const useProfileMutation = () => {
  const backend = useDirectoryBackend();
  const { workspaceId } = useChatDirectory();
  return useMeMutation(
    (body: ProfileRequest) =>
      backend.setMyProfile(requireWorkspace(workspaceId), body),
    "Couldn't save your profile",
    "inline"
  );
};

export const useStatusActions = () => ({
  dnd: useDndMutation(),
  presence: usePresenceMutation(),
  status: useStatusMutation("toast"),
});
