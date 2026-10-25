import type { ReadCursor } from "@avazal/schema/chat";
import type {
  ActivityPage,
  MessageActionRequest,
  MessagePage,
  ReadRequest,
  SidebarPage,
  ThreadPage,
  ThreadsPage,
} from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import { plainText, type RichText } from "@avazal/schema/chat-rich-text";
import type { MessageList } from "@avazal/schema/chat-surfaces";
import {
  type QueryClient,
  type QueryKey,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { workspaceKey } from "@/chat/chat-queries";
import { showChatNotice } from "@/chat/chat-toasts";
import {
  deleteMessage,
  editMessage,
  fetchPermalink,
  forwardMessage,
  markRead,
  runMessageAction,
  setPinned,
  setReaction,
} from "@/chat/chat-write-api";
import {
  cursorAt,
  edited,
  type MessageRef,
  type MessageUpdate,
  pinnedAs,
  reacted,
  refOf,
  tombstoned,
  unreadCount,
  unreadTarget,
  updateActivityPage,
  updateMessagePage,
  updateThreadPage,
  updateThreadsPage,
  withPin,
  withReadCursor,
  withSidebarUnread,
} from "@/chat/message-cache";
import { openExternal } from "@/chat/provider-links";
import { pinsKey } from "@/chat/surfaces-queries";

interface ReadTarget {
  readonly conversationId: ConversationId;
  readonly messageId: ExternalId;
  readonly threadRootId: ExternalId | null;
}

export interface MessageActions {
  readonly copyLink: (message: ChatMessage) => void;
  readonly copyText: (message: ChatMessage) => void;
  readonly edit: (message: ChatMessage, content: RichText) => void;
  readonly forward: (
    message: ChatMessage,
    target: ConversationId,
    note: RichText | null
  ) => Promise<unknown>;
  readonly markRead: (target: ReadTarget) => void;
  readonly markUnread: (message: ChatMessage) => void;
  readonly openInProvider: (message: ChatMessage) => void;
  readonly pin: (message: ChatMessage, pinned: boolean) => void;
  readonly react: (message: ChatMessage, emoji: string, on: boolean) => void;
  readonly remove: (message: ChatMessage) => void;
  readonly runAction: (
    message: ChatMessage,
    action: MessageActionRequest
  ) => Promise<unknown>;
}

type Snapshot = readonly (readonly [QueryKey, unknown])[];

const optimistic = <Vars>(
  queryClient: QueryClient,
  {
    patch,
    run,
    scope,
  }: {
    readonly patch: (vars: Vars) => void;
    readonly run: (vars: Vars) => Promise<unknown>;
    readonly scope: (vars: Vars) => readonly QueryKey[];
  }
) => ({
  mutationFn: run,
  onMutate: async (vars: Vars): Promise<Snapshot> => {
    const keys = scope(vars);
    await Promise.all(
      keys.map((queryKey) => queryClient.cancelQueries({ queryKey }))
    );
    const snapshot = keys.flatMap((queryKey) =>
      queryClient.getQueriesData({ queryKey })
    );
    patch(vars);
    return snapshot;
  },
  onError: (_error: unknown, _vars: Vars, snapshot: Snapshot | undefined) => {
    for (const [queryKey, data] of snapshot ?? []) {
      queryClient.setQueryData(queryKey, data);
    }
  },
  onSettled: (_data: unknown, _error: unknown, vars: Vars) =>
    Promise.all(
      scope(vars).map((queryKey) => queryClient.invalidateQueries({ queryKey }))
    ),
});

const isReply = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id;

const copy = async (id: string, title: string, text: string) => {
  await navigator.clipboard.writeText(text);
  showChatNotice(id, title);
};

interface ReadVars {
  readonly body: ReadRequest;
  readonly cursor: ReadCursor | null;
  readonly unread: number;
}

export function useMessageMutations(
  workspaceId: ChatWorkspaceId | null,
  me: ExternalId | null
): MessageActions {
  const queryClient = useQueryClient();
  const base = workspaceKey(workspaceId);
  const messagesKey = (conversationId: ConversationId) => [
    ...base,
    "messages",
    conversationId,
  ];
  const sidebarKey = [...base, "sidebar"];
  const messageScope = (message: ChatMessage): readonly QueryKey[] => [
    messagesKey(message.conversationId),
    [...base, "replies", message.conversationId],
    [...base, "threads"],
    [...base, "activity"],
  ];
  const readScope = ({ body }: ReadVars): readonly QueryKey[] => [
    messagesKey(body.conversationId),
    sidebarKey,
  ];

  const patchMessage = (ref: MessageRef, update: MessageUpdate) => {
    queryClient.setQueriesData<MessagePage>(
      { queryKey: messagesKey(ref.conversationId) },
      (page) => page && updateMessagePage(page, ref, update)
    );
    queryClient.setQueriesData<ThreadPage>(
      { queryKey: [...base, "replies", ref.conversationId] },
      (page) => page && updateThreadPage(page, ref, update)
    );
    queryClient.setQueriesData<ThreadsPage>(
      { queryKey: [...base, "threads"] },
      (page) => page && updateThreadsPage(page, ref, update)
    );
    queryClient.setQueriesData<ActivityPage>(
      { queryKey: [...base, "activity"] },
      (page) => page && updateActivityPage(page, ref, update)
    );
  };

  const messageMutation = <Vars extends { readonly message: ChatMessage }>(
    run: (vars: Vars) => Promise<unknown>,
    update: (vars: Vars) => MessageUpdate | null
  ) =>
    optimistic<Vars>(queryClient, {
      run,
      scope: ({ message }) => messageScope(message),
      patch: (vars) => {
        const next = update(vars);
        if (next !== null) {
          patchMessage(refOf(vars.message), next);
        }
      },
    });

  const reaction = useMutation(
    messageMutation<{
      readonly message: ChatMessage;
      readonly emoji: string;
      readonly on: boolean;
    }>(
      ({ message, emoji, on }) =>
        setReaction(message.conversationId, message.id, emoji, on),
      ({ emoji, on }) => (me === null ? null : reacted(emoji, me, on))
    )
  );
  const edit = useMutation(
    messageMutation<{
      readonly message: ChatMessage;
      readonly content: RichText;
    }>(
      ({ message, content }) =>
        editMessage(message.conversationId, message.id, content),
      ({ content }) => edited(content, new Date())
    )
  );
  const remove = useMutation(
    messageMutation<{ readonly message: ChatMessage }>(
      ({ message }) => deleteMessage(message.conversationId, message.id),
      () => tombstoned(new Date())
    )
  );
  const pin = useMutation(
    optimistic<{ readonly message: ChatMessage; readonly pinned: boolean }>(
      queryClient,
      {
        run: ({ message, pinned }) =>
          setPinned(message.conversationId, message.id, pinned),
        scope: ({ message }) => [
          ...messageScope(message),
          pinsKey(workspaceId, message.conversationId),
        ],
        patch: ({ message, pinned }) => {
          patchMessage(refOf(message), pinnedAs(pinned));
          queryClient.setQueryData<MessageList>(
            pinsKey(workspaceId, message.conversationId),
            (pins) => pins && withPin(pins, message, pinned)
          );
        },
      }
    )
  );
  const read = useMutation(
    optimistic<ReadVars>(queryClient, {
      run: ({ body }) => markRead(body),
      scope: readScope,
      patch: ({ body, cursor, unread }) => {
        if (cursor === null) {
          return;
        }
        queryClient.setQueryData<MessagePage>(
          messagesKey(body.conversationId),
          (page) => page && withReadCursor(page, cursor)
        );
        queryClient.setQueryData<SidebarPage>(
          sidebarKey,
          (page) => page && withSidebarUnread(page, body.conversationId, unread)
        );
      },
    })
  );
  const forward = useMutation({
    mutationFn: ({
      message,
      note,
      target,
    }: {
      readonly message: ChatMessage;
      readonly note: RichText | null;
      readonly target: ConversationId;
    }) => forwardMessage(message.conversationId, message.id, target, note),
    onSettled: (_data, _error, { target }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: messagesKey(target) }),
        queryClient.invalidateQueries({ queryKey: sidebarKey }),
      ]),
  });
  const action = useMutation({
    mutationFn: ({
      action: request,
      message,
    }: {
      readonly action: MessageActionRequest;
      readonly message: ChatMessage;
    }) => runMessageAction(message.conversationId, message.id, request),
    onSettled: (_data, _error, { message }) =>
      Promise.all(
        messageScope(message).map((queryKey) =>
          queryClient.invalidateQueries({ queryKey })
        )
      ),
  });
  const link = useMutation({
    mutationFn: async (message: ChatMessage) =>
      copy(
        `chat-link:${message.id}`,
        "Link copied",
        await fetchPermalink(message.conversationId, message.id)
      ),
  });
  const text = useMutation({
    mutationFn: (message: ChatMessage) =>
      copy(
        `chat-text:${message.id}`,
        "Text copied",
        plainText(message.content)
      ),
  });
  const threadList = (message: ChatMessage): readonly ChatMessage[] => {
    const rootId = message.thread?.rootId ?? null;
    const page =
      rootId === null
        ? undefined
        : queryClient.getQueryData<ThreadPage>([
            ...base,
            "replies",
            message.conversationId,
            rootId,
          ]);
    return page === undefined ? [] : [page.root, ...page.replies];
  };

  const markUnread = (message: ChatMessage) => {
    if (isReply(message)) {
      const target = unreadTarget(threadList(message), message.id);
      const rootId = message.thread?.rootId;
      if (target !== null && rootId !== undefined) {
        read.mutate({
          body: {
            conversationId: message.conversationId,
            messageId: target.id,
            threadRootId: rootId,
            unread: true,
          },
          cursor: null,
          unread: 0,
        });
      }
      return;
    }
    const page = queryClient.getQueryData<MessagePage>(
      messagesKey(message.conversationId)
    );
    const target =
      page === undefined ? null : unreadTarget(page.messages, message.id);
    if (page === undefined || target === null) {
      return;
    }
    const cursor = cursorAt(target);
    read.mutate({
      body: {
        conversationId: message.conversationId,
        messageId: target.id,
        unread: true,
      },
      cursor,
      unread: unreadCount(page.messages, cursor, me),
    });
  };

  const markReadTo = ({
    conversationId,
    messageId,
    threadRootId,
  }: ReadTarget) => {
    if (threadRootId !== null) {
      read.mutate({
        body: { conversationId, messageId, threadRootId, unread: false },
        cursor: null,
        unread: 0,
      });
      return;
    }
    const message = queryClient
      .getQueryData<MessagePage>(messagesKey(conversationId))
      ?.messages.find((entry) => entry.id === messageId);
    read.mutate({
      body: { conversationId, messageId, unread: false },
      cursor:
        message === undefined
          ? { conversationId, messageId, at: new Date() }
          : cursorAt(message),
      unread: 0,
    });
  };

  return {
    copyLink: (message) => link.mutate(message),
    copyText: (message) => text.mutate(message),
    edit: (message, content) => edit.mutate({ message, content }),
    forward: (message, target, note) =>
      forward.mutateAsync({ message, note, target }),
    markRead: markReadTo,
    markUnread,
    openInProvider: (message) =>
      openExternal(() => fetchPermalink(message.conversationId, message.id)),
    pin: (message, pinned) => pin.mutate({ message, pinned }),
    react: (message, emoji, on) => reaction.mutate({ message, emoji, on }),
    remove: (message) => remove.mutate({ message }),
    runAction: (message, request) =>
      action.mutateAsync({ action: request, message }),
  };
}
