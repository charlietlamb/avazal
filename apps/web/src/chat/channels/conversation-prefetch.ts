import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { Workspace } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { LaterState } from "@avazal/schema/chat/messages/saved";
import { loadHighlighter } from "@avazal/ui/lib/text/code-highlight";
import type {
  FetchQueryOptions,
  QueryClient,
  QueryKey,
} from "@tanstack/react-query";
import {
  keepPagesSynced,
  likeliestFirst,
} from "@/chat/channels/conversation-pages";
import { fileTabIds, untitledFileIds } from "@/chat/channels/conversation-tabs";
import {
  conversationQuery,
  emojiQuery,
  messagesQuery,
  repliesQuery,
  sidebarQuery,
  threadsQuery,
  workspacesQuery,
} from "@/chat/data/chat-queries";
import { API_DIRECTORY_BACKEND } from "@/chat/directory/directory-backend";
import { conversationMembersQuery } from "@/chat/directory/directory-queries";
import { MEDIA_WARM_LIMIT, warmMedia } from "@/chat/media/media-warmup";
import { API_SAVED_BACKEND } from "@/chat/saved/saved-backend";
import { laterQuery, sentQuery } from "@/chat/saved/saved-queries";
import { API_SURFACES_BACKEND } from "@/chat/surfaces/surfaces-backend";
import {
  bookmarksQuery,
  canvasDirectoryQuery,
  conversationFilesQuery,
  huddlesQuery,
  tabTitlesQuery,
} from "@/chat/surfaces/surfaces-queries";
import { prefetchCanvasTab, prefetchListTab } from "@/chat/tabs/tab-prefetch";
import { selectConnection } from "@/chat/workspace/workspace-state";
import { warmQuery } from "@/data/warm-query";
import { preloadRichEditor } from "@/documents/editor/editor-preload";
import { eachInTurn } from "@/lib/each-in-turn";
import { whenIdle } from "@/lib/when-idle";

const WARM_LIMIT = 24;
const FILE_WARM_LIMIT = 40;
const IDLE_MEDIA_LIMIT = 4;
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

const prefetchMessages = async (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  mediaLimit: number
) => {
  const query = messagesQuery(workspaceId, conversationId);
  await queryClient.prefetchQuery(query);
  const page = queryClient.getQueryData(query.queryKey);
  await (page === undefined
    ? undefined
    : warmMedia(workspaceId, page, mediaLimit));
};

const prefetchDetails = (
  queryClient: QueryClient,
  { id, capabilities }: Workspace,
  conversationId: ConversationId,
  onlyMissing = false
) => {
  const load = <T, K extends QueryKey>(
    options: FetchQueryOptions<T, Error, T, K>
  ) => warmQuery(queryClient, options, onlyMissing);
  return Promise.all([
    load(conversationQuery(id, conversationId)),
    load(
      bookmarksQuery(
        API_SURFACES_BACKEND,
        id,
        conversationId,
        capabilities.bookmarks
      )
    ),
    load(conversationMembersQuery(API_DIRECTORY_BACKEND, id, conversationId)),
  ]);
};

const hasFileTabs = ({ capabilities }: Workspace) =>
  capabilities.canvases || capabilities.lists;

export const prefetchConversation = (
  queryClient: QueryClient,
  workspace: Workspace,
  conversationId: ConversationId
) => {
  if (hasFileTabs(workspace)) {
    whenIdle(() => {
      warmTabs(queryClient, workspace, conversationId).catch(() => undefined);
    });
  }
  return Promise.all([
    prefetchMessages(
      queryClient,
      workspace.id,
      conversationId,
      MEDIA_WARM_LIMIT
    ),
    prefetchDetails(queryClient, workspace, conversationId),
  ]);
};

const previewConversation = (
  queryClient: QueryClient,
  workspace: Workspace,
  conversationId: ConversationId
) =>
  Promise.all([
    warmQuery(queryClient, messagesQuery(workspace.id, conversationId), true),
    prefetchDetails(queryClient, workspace, conversationId, true),
  ]);

const warmConversation = async (
  queryClient: QueryClient,
  workspace: Workspace,
  conversationId: ConversationId
) => {
  await prefetchDetails(queryClient, workspace, conversationId, true);
  await (hasFileTabs(workspace)
    ? warmTabs(queryClient, workspace, conversationId)
    : undefined);
  await prefetchMessages(
    queryClient,
    workspace.id,
    conversationId,
    IDLE_MEDIA_LIMIT
  );
};

/* Hovering or focusing a thread link is intent to open it: the read may ask the server to fetch missing replies, and the replies' images warm alongside. */
export const prefetchThread = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  rootId: ExternalId
) =>
  queryClient
    .fetchQuery(repliesQuery(workspaceId, conversationId, rootId))
    .then((page) =>
      warmMedia(workspaceId, { messages: [page.root, ...page.replies] })
    )
    .catch(() => undefined);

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
          : queryClient.prefetchQuery(
              conversationFilesQuery(
                API_SURFACES_BACKEND,
                connection.workspace.id,
                conversation
              )
            );
      })
      .catch(() => undefined);
  });
};

export const conversationsWorthWarming = (
  sidebar: SidebarPage
): readonly ConversationId[] =>
  likeliestFirst(sidebar)
    .slice(0, WARM_LIMIT)
    .map(({ conversation }) => conversation.id);

const warmConversations = async (
  queryClient: QueryClient,
  workspace: Workspace
) =>
  eachInTurn(
    conversationsWorthWarming(
      await queryClient.fetchQuery(sidebarQuery(workspace.id))
    ),
    (id) => warmConversation(queryClient, workspace, id)
  );

const warmFiles = async (
  queryClient: QueryClient,
  { id, capabilities }: Workspace
) => {
  const { canvases } = await queryClient.fetchQuery(canvasDirectoryQuery(id));
  const wanted = canvases.filter((entry) =>
    entry.kind === "canvas" ? capabilities.canvases : capabilities.lists
  );
  await eachInTurn(
    wanted.slice(0, FILE_WARM_LIMIT),
    ({ conversationId, fileId, kind }) =>
      kind === "canvas"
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
          })
  );
};

const warmSaved = (queryClient: QueryClient, workspaceId: ChatWorkspaceId) =>
  Promise.all([
    queryClient.prefetchQuery(huddlesQuery(API_SURFACES_BACKEND, workspaceId)),
    queryClient.prefetchQuery(sentQuery(workspaceId, API_SAVED_BACKEND)),
    ...LaterState.literals.map((state) =>
      queryClient.prefetchQuery(
        laterQuery(workspaceId, state, API_SAVED_BACKEND)
      )
    ),
  ]);

const warmed = new Set<string>();

export const warmWorkspaceOnce = (
  queryClient: QueryClient,
  workspace: Workspace
) => {
  if (warmed.has(workspace.id)) {
    return;
  }
  warmed.add(workspace.id);
  const synced = keepPagesSynced(queryClient, workspace.id);
  whenIdle(() => {
    if (workspace.capabilities.canvases) {
      preloadRichEditor();
    }
    loadHighlighter()
      .then(({ detectLanguage }) =>
        whenIdle(() => detectLanguage(LANGUAGE_WARMUP))
      )
      .catch(() => undefined);
    synced
      .then(() => warmSaved(queryClient, workspace.id))
      .then(() => warmConversations(queryClient, workspace))
      .then(() =>
        hasFileTabs(workspace) ? warmFiles(queryClient, workspace) : undefined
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
  },
  preload: boolean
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
    const warm = preload ? previewConversation : prefetchConversation;
    await warm(queryClient, connection.workspace, conversation);
  }
};
