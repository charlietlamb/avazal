import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type {
  LaterItem,
  LaterKey,
  LaterPage,
  LaterState,
} from "@avazal/schema/chat/messages/saved";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chatKeys } from "@/chat/data/chat-keys";
import {
  applyLater,
  findLater,
  LATER_STATES,
  type LaterChange,
  type LaterPages,
  type LaterPatch,
} from "@/chat/later/later-cache";
import { messageKeyOf } from "@/chat/messages/message-key";
import { useSavedBackend } from "@/chat/saved/saved-backend";
import { laterQuery } from "@/chat/saved/saved-queries";
import { showChatFailure } from "@/components/chat/feedback/chat-toasts";
import { optimisticMutation } from "@/data/mutate";

type LaterRequest =
  | { readonly kind: "save"; readonly message: ChatMessage }
  | { readonly kind: "set"; readonly key: LaterKey; readonly patch: LaterPatch }
  | { readonly kind: "remove"; readonly key: LaterKey };

export function useLater(workspaceId: ChatWorkspaceId | null) {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  useQuery(laterQuery(workspaceId, "in_progress", backend));
  const keyFor = (state: LaterState) => chatKeys.later(workspaceId, state);

  const pages = (): LaterPages => {
    const result: LaterPages = {};
    for (const state of LATER_STATES) {
      const page = queryClient.getQueryData<LaterPage>(keyFor(state));
      if (page !== undefined) {
        result[state] = page;
      }
    }
    return result;
  };

  const apply = (change: LaterChange) => {
    const next = applyLater(pages(), change);
    for (const state of LATER_STATES) {
      const page = next[state];
      if (page !== undefined) {
        queryClient.setQueryData(keyFor(state), page);
      }
    }
  };

  const changeOf = (request: LaterRequest): LaterChange =>
    request.kind === "save"
      ? { kind: "save", message: request.message, savedAt: new Date() }
      : request;

  const run = async (request: LaterRequest) => {
    switch (request.kind) {
      case "save":
        return backend.saveLater(messageKeyOf(request.message));
      case "set":
        return backend.saveLater({ ...request.key, ...request.patch });
      default:
        await backend.deleteLater(request.key);
        return null;
    }
  };

  const optimistic = optimisticMutation<LaterRequest, LaterItem | null>(
    queryClient,
    {
      run,
      scope: () => [chatKeys.later(workspaceId)],
      patch: (request) => apply(changeOf(request)),
    }
  );
  const mutation = useMutation({
    ...optimistic,
    onError: (error, request, snapshot) => {
      optimistic.onError(error, request, snapshot);
      showChatFailure("chat-later", "Couldn't update Later");
    },
    onSuccess: (item) => {
      if (item !== null) {
        apply({ kind: "server", item });
      }
    },
  });

  return {
    isSaved: (message: ChatMessage) =>
      findLater(Object.values(pages()), messageKeyOf(message)) !== undefined,
    save: (message: ChatMessage) => mutation.mutate({ kind: "save", message }),
    set: (key: LaterKey, patch: LaterPatch) =>
      mutation.mutate({ kind: "set", key, patch }),
    remove: (key: LaterKey) => mutation.mutate({ kind: "remove", key }),
  };
}
