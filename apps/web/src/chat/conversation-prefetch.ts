import type { Workspace } from "@avazal/schema/chat";
import type {
  MessagePage,
  SidebarPage,
  SidebarRow,
} from "@avazal/schema/chat-api";
import type { ConversationId } from "@avazal/schema/chat-ids";
import { loadHighlighter } from "@avazal/ui/lib/code-highlight";
import type { QueryClient } from "@tanstack/react-query";
import {
  conversationQuery,
  messagesQuery,
  repliesQuery,
  sidebarQuery,
  workspacesQuery,
} from "@/chat/chat-queries";
import { fileTabIds } from "@/chat/conversation-tabs";
import { API_DIRECTORY_BACKEND } from "@/chat/directory-backend";
import { conversationMembersQuery } from "@/chat/directory-queries";
import { API_SURFACES_BACKEND } from "@/chat/surfaces-backend";
import {
  bookmarksQuery,
  conversationFilesQuery,
  pinsQuery,
} from "@/chat/surfaces-queries";
import { selectConnection } from "@/chat/workspace-state";
import { canvasDocumentQuery } from "@/documents/canvas-document-query";
import { preloadRichEditor } from "@/documents/editor-preload";
import { whenIdle } from "@/lib/when-idle";
import { tasksQuery, taskViewQuery } from "@/tasks/tasks-queries";

const WARM_LIMIT = 12;
const THREAD_WARM_LIMIT = 5;
const LANGUAGE_WARMUP = "const ready = true;";

const warmTabs = async (
  queryClient: QueryClient,
  { id, capabilities }: Workspace,
  conversationId: ConversationId
) => {
  const { conversation } = await queryClient.ensureQueryData(
    conversationQuery(id, conversationId)
  );
  const canvases = capabilities.canvases
    ? fileTabIds(conversation.tabs, "canvas")
    : [];
  const lists = capabilities.lists ? fileTabIds(conversation.tabs, "list") : [];
  await Promise.all([
    ...canvases.map((fileId) =>
      queryClient.prefetchQuery(
        canvasDocumentQuery(
          queryClient,
          API_SURFACES_BACKEND,
          id,
          conversationId,
          fileId
        )
      )
    ),
    ...lists.flatMap((fileId) => {
      const key = { workspaceId: id, conversationId, fileId };
      return [
        queryClient.prefetchQuery(tasksQuery(API_SURFACES_BACKEND, key)),
        queryClient.prefetchQuery(taskViewQuery(API_SURFACES_BACKEND, key)),
      ];
    }),
  ]);
};

export const prefetchConversation = (
  queryClient: QueryClient,
  workspace: Workspace,
  conversationId: ConversationId
) => {
  const { id, capabilities } = workspace;
  if (capabilities.canvases || capabilities.lists) {
    whenIdle(() => {
      warmTabs(queryClient, workspace, conversationId).catch(() => undefined);
    });
  }
  return Promise.all([
    queryClient.prefetchQuery(messagesQuery(id, conversationId)),
    queryClient.prefetchQuery(conversationQuery(id, conversationId)),
    queryClient.prefetchQuery(
      bookmarksQuery(
        API_SURFACES_BACKEND,
        id,
        conversationId,
        capabilities.bookmarks
      )
    ),
    queryClient.prefetchQuery(
      pinsQuery(API_SURFACES_BACKEND, id, conversationId, capabilities.pins)
    ),
    queryClient.prefetchQuery(
      conversationMembersQuery(API_DIRECTORY_BACKEND, id, conversationId)
    ),
  ]);
};

const latestReply = ({ thread }: MessagePage["messages"][number]) =>
  thread?.latestReplyAt?.getTime() ?? 0;

export const threadsWorthWarming = (page: MessagePage) =>
  page.messages
    .filter(
      ({ id, thread }) =>
        thread !== null && thread.rootId === id && thread.replyCount > 0
    )
    .toSorted((left, right) => latestReply(right) - latestReply(left))
    .slice(0, THREAD_WARM_LIMIT)
    .map(({ id }) => id);

const warmThreads = async (
  queryClient: QueryClient,
  workspaceId: Workspace["id"],
  conversationId: ConversationId
) => {
  const page = await queryClient.ensureQueryData(
    messagesQuery(workspaceId, conversationId)
  );
  await Promise.all(
    threadsWorthWarming(page).map((rootId) =>
      queryClient.prefetchQuery(
        repliesQuery(workspaceId, conversationId, rootId)
      )
    )
  );
};

export const warmOpenedConversation = (
  queryClient: QueryClient,
  {
    conversation,
    workspace,
  }: {
    readonly conversation: ConversationId | undefined;
    readonly workspace: string | undefined;
  }
) => {
  if (conversation === undefined) {
    return;
  }
  whenIdle(() => {
    queryClient
      .ensureQueryData(workspacesQuery)
      .then((workspaces) => {
        const connection = selectConnection(workspaces, workspace);
        return connection === null
          ? undefined
          : Promise.all([
              queryClient.prefetchQuery(
                conversationFilesQuery(
                  API_SURFACES_BACKEND,
                  connection.workspace.id,
                  conversation
                )
              ),
              warmThreads(queryClient, connection.workspace.id, conversation),
            ]);
      })
      .catch(() => undefined);
  });
};

const latest = ({ conversation }: SidebarRow) =>
  conversation.latestMessageAt?.getTime() ?? 0;

export const conversationsWorthWarming = (
  sidebar: SidebarPage
): readonly ConversationId[] =>
  sidebar.rows
    .filter((row) => !(row.closed || row.conversation.archived))
    .toSorted(
      (left, right) =>
        right.mentions - left.mentions ||
        Number(right.unread > 0) - Number(left.unread > 0) ||
        latest(right) - latest(left)
    )
    .slice(0, WARM_LIMIT)
    .map(({ conversation }) => conversation.id);

const warmConversations = async (
  queryClient: QueryClient,
  workspace: Workspace,
  sidebar: SidebarPage
) => {
  for (const conversationId of conversationsWorthWarming(sidebar)) {
    await prefetchConversation(queryClient, workspace, conversationId).catch(
      () => undefined
    );
  }
};

const warmed = new Set<string>();

export const warmWorkspaceOnce = (
  queryClient: QueryClient,
  workspace: Workspace
) => {
  if (warmed.has(workspace.id)) {
    return;
  }
  warmed.add(workspace.id);
  whenIdle(() => {
    if (workspace.capabilities.canvases) {
      preloadRichEditor();
    }
    loadHighlighter()
      .then(({ detectLanguage }) =>
        whenIdle(() => detectLanguage(LANGUAGE_WARMUP))
      )
      .catch(() => undefined);
    queryClient
      .fetchQuery(sidebarQuery(workspace.id))
      .then((sidebar) => warmConversations(queryClient, workspace, sidebar))
      .catch(() => undefined);
  });
};

export const preloadChat = async (
  queryClient: QueryClient,
  {
    conversation,
    workspace,
  }: {
    readonly conversation: ConversationId | undefined;
    readonly workspace: string | undefined;
  }
) => {
  const connection = selectConnection(
    await queryClient.ensureQueryData(workspacesQuery),
    workspace
  );
  if (connection === null) {
    return;
  }
  warmWorkspaceOnce(queryClient, connection.workspace);
  if (conversation !== undefined) {
    await prefetchConversation(queryClient, connection.workspace, conversation);
  }
};
