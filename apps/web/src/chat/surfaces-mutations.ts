import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type {
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
} from "@avazal/schema/chat-surfaces";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  draftBookmark,
  patchBookmark,
  replaceBookmark,
  withBookmark,
  withoutBookmark,
} from "@/chat/bookmark-cache";
import { chatKeys } from "@/chat/chat-keys";
import { failureNotice } from "@/chat/chat-toasts";
import { pendingId } from "@/chat/composer/outbox";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { snapshotOf } from "@/data/mutate";
import { INLINE_ERRORS } from "@/errors/error-policy";

type BookmarkVars =
  | { readonly kind: "add"; readonly body: BookmarkRequest }
  | {
      readonly kind: "edit";
      readonly id: ExternalId;
      readonly body: BookmarkPatch;
    }
  | { readonly kind: "remove"; readonly id: ExternalId };

const FAILED_TITLE: Record<BookmarkVars["kind"], string> = {
  add: "Bookmark not added",
  edit: "Bookmark not saved",
  remove: "Bookmark not removed",
};

export function useBookmarkMutations(
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  service: string
) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const notice = failureNotice(service);
  const queryKey = chatKeys.bookmarks(workspaceId, conversationId);
  const setList = (update: (list: BookmarkList) => BookmarkList) =>
    queryClient.setQueryData<BookmarkList>(
      queryKey,
      (list) => list && update(list)
    );
  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: async (
      vars: BookmarkVars & { readonly draftId: ExternalId }
    ) => {
      switch (vars.kind) {
        case "add":
          return backend.addBookmark(conversationId, vars.body);
        case "edit":
          return backend.editBookmark(conversationId, vars.id, vars.body);
        default:
          await backend.removeBookmark(conversationId, vars.id);
          return null;
      }
    },
    onMutate: async (vars) => {
      const snapshot = await snapshotOf<BookmarkList>(queryClient, queryKey);
      switch (vars.kind) {
        case "add":
          setList((list) =>
            withBookmark(list, draftBookmark(vars.draftId, vars.body))
          );
          break;
        case "edit":
          setList((list) => patchBookmark(list, vars.id, vars.body));
          break;
        default:
          setList((list) => withoutBookmark(list, vars.id));
      }
      return snapshot;
    },
    onSuccess: (saved, vars) => {
      if (saved !== null) {
        setList((list) =>
          replaceBookmark(
            list,
            vars.kind === "add" ? vars.draftId : saved.id,
            saved
          )
        );
      }
    },
    onError: (error, vars, snapshot) => {
      queryClient.setQueryData(queryKey, snapshot);
      notice(`chat-bookmark:${vars.draftId}`, FAILED_TITLE[vars.kind], error);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
  const run = (vars: BookmarkVars) =>
    mutation.mutate({
      ...vars,
      draftId: pendingId(crypto.randomUUID()),
    });
  return {
    add: (body: BookmarkRequest) => run({ kind: "add", body }),
    edit: (id: ExternalId, body: BookmarkPatch) =>
      run({ kind: "edit", id, body }),
    remove: (id: ExternalId) => run({ kind: "remove", id }),
  };
}
