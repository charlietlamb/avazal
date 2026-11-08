import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type {
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
} from "@avazal/schema/chat/surfaces";
import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { pendingId } from "@/chat/composer/outbox/outbox";
import { chatKeys } from "@/chat/data/chat-keys";
import {
  draftBookmark,
  patchBookmark,
  replaceBookmark,
  withBookmark,
  withoutBookmark,
} from "@/chat/saved/bookmark-cache";
import {
  type SurfacesBackend,
  useSurfacesBackend,
} from "@/chat/surfaces/surfaces-backend";
import { failureNotice } from "@/components/chat/feedback/chat-toasts";
import { optimisticMutation } from "@/data/mutate";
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

type DraftedBookmark = BookmarkVars & { readonly draftId: ExternalId };

export const bookmarkMutation = (
  queryClient: QueryClient,
  backend: Pick<
    SurfacesBackend,
    "addBookmark" | "editBookmark" | "removeBookmark"
  >,
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId
) => {
  const queryKey = chatKeys.bookmarks(workspaceId, conversationId);
  const setList = (update: (list: BookmarkList) => BookmarkList) =>
    queryClient.setQueryData<BookmarkList>(
      queryKey,
      (list) => list && update(list)
    );
  const run = async (vars: DraftedBookmark) => {
    switch (vars.kind) {
      case "add":
        return backend.addBookmark(conversationId, vars.body);
      case "edit":
        return backend.editBookmark(conversationId, vars.id, vars.body);
      default:
        await backend.removeBookmark(conversationId, vars.id);
        return null;
    }
  };
  const patch = (vars: DraftedBookmark) => {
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
  };
  return {
    ...optimisticMutation(queryClient, {
      run,
      scope: () => [queryKey],
      patch,
    }),
    meta: INLINE_ERRORS,
    onSuccess: (
      saved: Awaited<ReturnType<typeof run>>,
      vars: DraftedBookmark
    ) => {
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
  };
};

export function useBookmarkMutations(
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  service: string
) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const notice = failureNotice(service);
  const optimistic = bookmarkMutation(
    queryClient,
    backend,
    workspaceId,
    conversationId
  );
  const mutation = useMutation({
    ...optimistic,
    onError: (error, vars, snapshot) => {
      optimistic.onError(error, vars, snapshot);
      notice(`chat-bookmark:${vars.draftId}`, FAILED_TITLE[vars.kind], error);
    },
  });
  const mutate = (vars: BookmarkVars) =>
    mutation.mutate({ ...vars, draftId: pendingId(crypto.randomUUID()) });
  return {
    add: (body: BookmarkRequest) => mutate({ kind: "add", body }),
    edit: (id: ExternalId, body: BookmarkPatch) =>
      mutate({ kind: "edit", id, body }),
    remove: (id: ExternalId) => mutate({ kind: "remove", id }),
  };
}
