import type { DirectoryBackend } from "@/chat/directory/directory-backend";
import { FIXTURE_DIRECTORY_BACKEND as base } from "@/components/dev/chat/backends/chat-directory-backend";
import type { DialogState } from "@/components/dev/chat/scenes/chat-dialog-scenes";
import { pending } from "@/components/dev/settle";
import { ApiError } from "@/lib/network/api";

export function dialogResult<A>(
  state: DialogState,
  operation: () => Promise<A>
): Promise<A> {
  if (state === "pending") {
    return pending();
  }
  if (state === "failed") {
    return Promise.reject(new ApiError("/v1/chat/preview", 500));
  }
  return operation();
}

const backend = (state: DialogState): DirectoryBackend => ({
  ...base,
  actOnConversation: (...args) =>
    dialogResult(state, () => base.actOnConversation(...args)),
  createChannel: (...args) =>
    dialogResult(state, () => base.createChannel(...args)),
  inviteMembers: (...args) =>
    dialogResult(state, () => base.inviteMembers(...args)),
  openDirectMessage: (...args) =>
    dialogResult(state, () => base.openDirectMessage(...args)),
  removeMember: (...args) =>
    dialogResult(state, () => base.removeMember(...args)),
  setMyProfile: (...args) =>
    dialogResult(state, () => base.setMyProfile(...args)),
  setMyStatus: (...args) =>
    dialogResult(state, () => base.setMyStatus(...args)),
  updateConversation: (...args) =>
    dialogResult(state, () => base.updateConversation(...args)),
});

export const DIALOG_BACKENDS = {
  idle: base,
  pending: backend("pending"),
  failed: backend("failed"),
};
