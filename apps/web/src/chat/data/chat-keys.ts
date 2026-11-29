import type { ActivityTab } from "@avazal/schema/chat/api/read";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { LaterState } from "@avazal/schema/chat/messages/saved";
import type { QueryKey } from "@tanstack/react-query";

type WorkspaceRef = ChatWorkspaceId | null;
type ConversationRef = ConversationId | null;

const ROOT = "chat";
const SIDEBAR = "sidebar";
const MESSAGES = "messages";
const ACTIVITY = "activity";
const REPLIES = "replies";
const CONVERSATION = "conversation";
const EMOJI = "emoji";
const CONVERSATION_MEMBERS = "conversation-members";

const tail = (...parts: readonly unknown[]) =>
  parts.filter((part) => part !== undefined);

const workspace = (workspaceId: WorkspaceRef) => [ROOT, workspaceId] as const;

const within =
  (name: string) =>
  (workspaceId: WorkspaceRef, ...parts: readonly unknown[]) =>
    [...workspace(workspaceId), name, ...tail(...parts)] as const;

const messages = within(MESSAGES);
const replies = within(REPLIES);
const activity = within(ACTIVITY);
const later = within("later");
const directory = within("directory");

export const chatKeys = {
  all: [ROOT] as const,
  workspaces: [ROOT, "workspaces"] as const,
  providers: [ROOT, "providers"] as const,
  preferences: [ROOT, "preferences"] as const,
  assistant: [ROOT, "assistant"] as const,
  owed: [ROOT, "assistant", "owed"] as const,
  tracking: (conversationId: ConversationId) =>
    [ROOT, "assistant", "tracking", conversationId] as const,
  snippet: (href: string | null) => [ROOT, "snippet", href] as const,
  readingPosition: (resetKey: string) => ["chat-reading", resetKey] as const,
  olderMessages: (conversationId: ConversationRef) =>
    [ROOT, "older-messages", conversationId] as const,
  threadImport: (
    conversationId: ExternalId | null,
    rootId: ExternalId | null
  ) => ["chat-thread-import", conversationId, rootId] as const,
  workspace,
  sidebar: (workspaceId: WorkspaceRef) =>
    [...workspace(workspaceId), SIDEBAR] as const,
  messages: (
    workspaceId: WorkspaceRef,
    conversationId?: ConversationRef,
    around?: ExternalId
  ) => messages(workspaceId, conversationId, around),
  olderPage: (
    workspaceId: WorkspaceRef,
    conversationId: ConversationId,
    before: ExternalId
  ) => messages(workspaceId, conversationId, { before }),
  conversation: within(CONVERSATION),
  replies: (
    workspaceId: WorkspaceRef,
    conversationId?: ConversationRef,
    rootId?: ExternalId | null
  ) => replies(workspaceId, conversationId, rootId),
  activity: (workspaceId: WorkspaceRef, tab?: ActivityTab) =>
    activity(workspaceId, tab),
  threads: within("threads"),
  emoji: within(EMOJI),
  scheduled: within("scheduled"),
  drafts: within("drafts"),
  sent: within("sent"),
  later: (workspaceId: WorkspaceRef, state?: LaterState) =>
    later(workspaceId, state),
  activityDone: within("activity-done"),
  directory: (
    workspaceId: WorkspaceRef,
    kind?: "affinity" | "channels" | "people" | "usergroups"
  ) => directory(workspaceId, kind),
  conversationMembers: within(CONVERSATION_MEMBERS),
  profile: within("profile"),
  search: within("search"),
  huddles: within("huddles"),
  conversationFiles: within("conversation-files"),
  bookmarks: within("bookmarks"),
  canvas: within("canvas"),
  canvases: within("canvases"),
  canvasDocument: within("canvas-document"),
  importSettings: within("import-settings"),
  importUnjoined: within("import-unjoined"),
  sidebarAll: within("sidebar-all"),
  tabTitles: within("tab-titles"),
  tasks: within("tasks"),
  featuredWorkflows: within("featured-workflows"),
  delivery: within("delivery"),
} as const;

export const isWorkspaceScopedKey = (queryKey: QueryKey) =>
  queryKey[0] === ROOT && queryKey.length > 2;

const isScope = (scope: string) => (queryKey: QueryKey) =>
  queryKey[0] === ROOT && queryKey[2] === scope;

export const isSidebarKey = isScope(SIDEBAR);

export const isOlderPageKey = (queryKey: QueryKey) =>
  isScope(MESSAGES)(queryKey) &&
  typeof queryKey[4] === "object" &&
  queryKey[4] !== null;

export const isFileTasksKey =
  (workspaceId: ChatWorkspaceId, fileId: string) => (queryKey: QueryKey) =>
    queryKey[1] === workspaceId &&
    isScope("tasks")(queryKey) &&
    queryKey[4] === fileId &&
    queryKey[5] !== "view";

export const isRepliesKey = (
  workspaceId: ChatWorkspaceId,
  queryKey: QueryKey
) => queryKey[1] === workspaceId && isScope(REPLIES)(queryKey);

const PER_CONVERSATION = new Set<unknown>([MESSAGES, REPLIES, CONVERSATION]);
const RESUMABLE = new Set<unknown>([
  MESSAGES,
  REPLIES,
  CONVERSATION,
  CONVERSATION_MEMBERS,
  EMOJI,
]);

export const isResumableKey = (
  workspaceId: ChatWorkspaceId,
  queryKey: QueryKey
) =>
  queryKey[0] === ROOT &&
  queryKey[1] === workspaceId &&
  RESUMABLE.has(queryKey[2]);

export const conversationOfKey = (
  workspaceId: ChatWorkspaceId,
  queryKey: QueryKey
): ConversationId | null =>
  queryKey[0] === ROOT &&
  queryKey[1] === workspaceId &&
  PER_CONVERSATION.has(queryKey[2]) &&
  typeof queryKey[3] === "string"
    ? (queryKey[3] as ConversationId)
    : null;
