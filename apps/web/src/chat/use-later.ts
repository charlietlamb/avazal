import type { ChatWorkspaceId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type {
  LaterKey,
  LaterPage,
  LaterState,
} from "@avazal/schema/chat-saved";
import {
  type QueryKey,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { showChatFailure } from "@/chat/chat-toasts";
import {
  applyLater,
  findLater,
  LATER_STATES,
  type LaterChange,
  type LaterPages,
  type LaterPatch,
  laterKeyOf,
} from "@/chat/later-cache";
import { useSavedBackend } from "@/chat/saved-backend";
import { laterKey, laterQuery } from "@/chat/saved-queries";

type Snapshot = readonly (readonly [QueryKey, unknown])[];

type LaterRequest =
  | { readonly kind: "save"; readonly message: ChatMessage }
  | { readonly kind: "set"; readonly key: LaterKey; readonly patch: LaterPatch }
  | { readonly kind: "remove"; readonly key: LaterKey };

export function useLater(workspaceId: ChatWorkspaceId | null) {
  const backend = useSavedBackend();
  const queryClient = useQueryClient();
  useQuery(laterQuery(workspaceId, "in_progress", backend));
  const keyFor = (state: LaterState) =>
    laterQuery(workspaceId, state, backend).queryKey;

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
        return backend.saveLater(laterKeyOf(request.message));
      case "set":
        return backend.saveLater({ ...request.key, ...request.patch });
      default:
        await backend.deleteLater(request.key);
        return null;
    }
  };

  const mutation = useMutation({
    mutationFn: run,
    onMutate: async (request: LaterRequest): Promise<Snapshot> => {
      const queryKey = laterKey(workspaceId);
      await queryClient.cancelQueries({ queryKey });
      const snapshot = queryClient.getQueriesData({ queryKey });
      apply(changeOf(request));
      return snapshot;
    },
    onError: (_error, _request, snapshot) => {
      for (const [queryKey, data] of snapshot ?? []) {
        queryClient.setQueryData(queryKey, data);
      }
      showChatFailure("chat-later", "Couldn't update Later");
    },
    onSuccess: (item) => {
      if (item !== null) {
        apply({ kind: "server", item });
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: laterKey(workspaceId) }),
  });

  return {
    isSaved: (message: ChatMessage) =>
      findLater(Object.values(pages()), laterKeyOf(message)) !== undefined,
    save: (message: ChatMessage) => mutation.mutate({ kind: "save", message }),
    set: (key: LaterKey, patch: LaterPatch) =>
      mutation.mutate({ kind: "set", key, patch }),
    remove: (key: LaterKey) => mutation.mutate({ kind: "remove", key }),
  };
}
