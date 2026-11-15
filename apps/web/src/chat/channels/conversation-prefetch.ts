import type {
  MessagePage,
  SidebarPage,
  SidebarRow,
} from "@avazal/schema/chat/api/read";
import type { Workspace } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { loadHighlighter } from "@avazal/ui/lib/text/code-highlight";
import type { QueryClient } from "@tanstack/react-query";
import { fileTabIds, untitledFileIds } from "@/chat/channels/conversation-tabs";
import {
  conversationQuery,
  emojiQuery,
  messagesQuery,
  repliesQuery,
  sidebarQuery,
  threadsQuery,
  warmRepliesQuery,
  workspacesQuery,
} from "@/chat/data/chat-queries";
import { API_DIRECTORY_BACKEND } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { MEDIA_WARM_LIMIT, warmMedia } from "@/chat/media/media-warmup";
import { API_SURFACES_BACKEND } from "@/chat/surfaces/surfaces-backend";
import {
  bookmarksQuery,
  canvasDirectoryQuery,
  conversationFilesQuery,
  tabTitlesQuery,
} from "@/chat/surfaces/surfaces-queries";
import { prefetchCanvasTab, prefetchListTab } from "@/chat/tabs/tab-prefetch";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { preloadRichEditor } from "@/documents/editor/editor-preload";
import { whenIdle } from "@/lib/when-idle";

const WARM_LIMIT = 8;
const THREAD_WARM_LIMIT = 5;
const IDLE_THREAD_WARM_LIMIT = 3;
const IDLE_MEDIA_LIMIT = 4;
const CANVAS_WARM_LIMIT = 40;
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
  const untitled = untitledFileIds(conversation.tabs);
  await Promise.all([
    ...(untitled.length === 0
      ? []
      : [
          queryClient.prefetchQuery(
            tabTitlesQuery(API_SURFACES_BACKEND, id, conversationId, untitled)
          ),
        ]),
    ...canvases.map((fileId) =>
      prefetchCanvasTab(
        queryClient,
        API_SURFACES_BACKEND,
        id,
        conversationId,
        fileId
      )
    ),
    ...lists.map((fileId) =>
      prefetchListTab(queryClient, API_SURFACES_BACKEND, {
        workspaceId: id,
        conversationId,
        fileId,
      })
    ),
  ]);
};

export const prefetchWorkspace = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId
) =>
  Promise.all([
    queryClient.prefetchQuery(sidebarQuery(workspaceId)),
    queryClient.prefetchQuery(threadsQuery(workspaceId)),
    queryClient.prefetchQuery(emojiQuery(workspaceId)),
  ]);

const prefetchMessages = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  mediaLimit = MEDIA_WARM_LIMIT
) =>
  Promise.all([
    queryClient
      .prefetchQuery(messagesQuery(workspaceId, conversationId))
      .then(() => {
        const page = queryClient.getQueryData(
          messagesQuery(workspaceId, conversationId).queryKey
        );
        if (page !== undefined) {
          warmMedia(workspaceId, page, mediaLimit);
        }
      }),
    queryClient.prefetchQuery(conversationQuery(workspaceId, conversationId)),
  ]);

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
    prefetchMessages(queryClient, id, conversationId),
    queryClient.prefetchQuery(
      bookmarksQuery(
        API_SURFACES_BACKEND,
        id,
        conversationId,
        capabilities.bookmarks
      )
    ),
    queryClient.prefetchQuery(
      conversationMembersQuery(API_DIRECTORY_BACKEND, id, conversationId)
    ),
  ]);
};

const latestReply = ({ thread }: MessagePage["messages"][number]) =>
  thread?.latestReplyAt?.getTime() ?? 0;

export const threadsWorthWarming = (
  page: MessagePage,
  limit = THREAD_WARM_LIMIT
) =>
  page.messages
    .filter(
      ({ id, thread }) =>
        thread !== null && thread.rootId === id && thread.replyCount > 0
    )
    .toSorted((left, right) => latestReply(right) - latestReply(left))
    .slice(0, limit)
    .map(({ id }) => id);

const warmThreads = async (
  queryClient: QueryClient,
  workspaceId: Workspace["id"],
  conversationId: ConversationId,
  limit = THREAD_WARM_LIMIT
) => {
  const page = await queryClient.ensureQueryData(
    messagesQuery(workspaceId, conversationId)
  );
  await Promise.all(
    threadsWorthWarming(page, limit).map((rootId) =>
      queryClient.prefetchQuery(
        warmRepliesQuery(workspaceId, conversationId, rootId)
      )
    )
  );
};

/* Hovering or focusing a thread link is intent to open it: the read may ask the server to fetch missing replies, and the replies' images warm alongside. */
export const prefetchThread = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  rootId: ExternalId
) => {
  const query = repliesQuery(workspaceId, conversationId, rootId);
  const missing =
    queryClient.getQueryData(query.queryKey)?.missingReplies === true;
  return queryClient
    .fetchQuery(missing ? { ...query, staleTime: 0 } : query)
    .then((page) =>
      warmMedia(workspaceId, { messages: [page.root, ...page.replies] })
    )
    .catch(() => undefined);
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
    await Promise.all([
      prefetchMessages(
        queryClient,
        workspace.id,
        conversationId,
        IDLE_MEDIA_LIMIT
      ),
      warmTabs(queryClient, workspace, conversationId),
      warmThreads(
        queryClient,
        workspace.id,
        conversationId,
        IDLE_THREAD_WARM_LIMIT
      ),
    ]).catch(() => undefined);
  }
};

const warmCanvases = async (
  queryClient: QueryClient,
  { id, capabilities }: Workspace
) => {
  const { canvases } = await queryClient.fetchQuery(canvasDirectoryQuery(id));
  const wanted = canvases.filter((entry) =>
    entry.kind === "canvas" ? capabilities.canvases : capabilities.lists
  );
  for (const { conversationId, fileId, kind } of wanted.slice(
    0,
    CANVAS_WARM_LIMIT
  )) {
    await (kind === "canvas"
      ? prefetchCanvasTab(
          queryClient,
          API_SURFACES_BACKEND,
          id,
          conversationId,
          fileId
        )
      : prefetchListTab(queryClient, API_SURFACES_BACKEND, {
          workspaceId: id,
          conversationId,
          fileId,
        }));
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
      .then(() =>
        workspace.capabilities.canvases || workspace.capabilities.lists
          ? warmCanvases(queryClient, workspace)
          : undefined
      )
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
