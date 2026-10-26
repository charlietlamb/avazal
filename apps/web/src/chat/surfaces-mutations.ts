import {
  type ChatWorkspaceId,
  type ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatList, ListCell, ListItem } from "@avazal/schema/chat-lists";
import type {
  BookmarkList,
  BookmarkPatch,
  BookmarkRequest,
} from "@avazal/schema/chat-surfaces";
import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  draftBookmark,
  patchBookmark,
  replaceBookmark,
  withBookmark,
  withoutBookmark,
} from "@/chat/bookmark-cache";
import { showChatFailure } from "@/chat/chat-toasts";
import { failureReason } from "@/chat/composer/send-failure";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { bookmarksKey, listKey } from "@/chat/surfaces-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

const snapshotOf = async <T>(queryClient: QueryClient, queryKey: QueryKey) => {
  await queryClient.cancelQueries({ queryKey });
  return queryClient.getQueryData<T>(queryKey);
};

const failureNotice =
  (service: string) => (id: string, title: string, error: unknown) =>
    showChatFailure(id, title, failureReason(error, service));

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
  const queryKey = bookmarksKey(workspaceId, conversationId);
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
      draftId: ExternalId.make(`pending:${crypto.randomUUID()}`),
    });
  return {
    add: (body: BookmarkRequest) => run({ kind: "add", body }),
    edit: (id: ExternalId, body: BookmarkPatch) =>
      run({ kind: "edit", id, body }),
    remove: (id: ExternalId) => run({ kind: "remove", id }),
  };
}

interface CellVars {
  readonly cell: ListCell;
  readonly columnId: string;
  readonly itemId: ExternalId;
}

const withCell = (list: ChatList, vars: CellVars): ChatList => ({
  ...list,
  items: list.items.map((item) =>
    item.id === vars.itemId
      ? { ...item, cells: { ...item.cells, [vars.columnId]: vars.cell } }
      : item
  ),
});

const withItem = (list: ChatList, saved: ListItem): ChatList => ({
  ...list,
  items: list.items.map((item) => (item.id === saved.id ? saved : item)),
});

export function useListCellMutation(
  workspaceId: ChatWorkspaceId | null,
  conversationId: ConversationId,
  fileId: ExternalId,
  service: string
) {
  const backend = useSurfacesBackend();
  const queryClient = useQueryClient();
  const notice = failureNotice(service);
  const queryKey = listKey(workspaceId, conversationId, fileId);
  const mutation = useMutation({
    meta: INLINE_ERRORS,
    mutationFn: (vars: CellVars) =>
      backend.updateListItem(conversationId, fileId, vars.itemId, {
        columnId: vars.columnId,
        cell: vars.cell,
      }),
    onMutate: async (vars) => {
      const snapshot = await snapshotOf<ChatList>(queryClient, queryKey);
      queryClient.setQueryData<ChatList>(
        queryKey,
        (list) => list && withCell(list, vars)
      );
      return snapshot;
    },
    onSuccess: (saved) =>
      queryClient.setQueryData<ChatList>(
        queryKey,
        (list) => list && withItem(list, saved)
      ),
    onError: (error, vars, snapshot) => {
      queryClient.setQueryData(queryKey, snapshot);
      notice(
        `chat-list-cell:${vars.itemId}:${vars.columnId}`,
        "Not saved",
        error
      );
    },
  });
  return (vars: CellVars) => mutation.mutate(vars);
}
