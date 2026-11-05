import type { ActivityTab } from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { LaterState } from "@avazal/schema/chat-saved";
import type { QueryKey } from "@tanstack/react-query";

type WorkspaceRef = ChatWorkspaceId | null;
type ConversationRef = ConversationId | null;

const ROOT = "chat";
const SIDEBAR = "sidebar";
const MESSAGES = "messages";
const ACTIVITY = "activity";

const tail = (...parts: readonly unknown[]) =>
  parts.filter((part) => part !== undefined);

const workspace = (workspaceId: WorkspaceRef) => [ROOT, workspaceId] as const;

const within =
  (name: string) =>
  (workspaceId: WorkspaceRef, ...parts: readonly unknown[]) =>
    [...workspace(workspaceId), name, ...tail(...parts)] as const;

const messages = within(MESSAGES);
const replies = within("replies");
const activity = within(ACTIVITY);
const later = within("later");
const directory = within("directory");

export const chatKeys = {
  all: [ROOT] as const,
  workspaces: [ROOT, "workspaces"] as const,
  providers: [ROOT, "providers"] as const,
  preferences: [ROOT, "preferences"] as const,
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
  conversation: within("conversation"),
  replies: (
    workspaceId: WorkspaceRef,
    conversationId?: ConversationRef,
    rootId?: ExternalId | null
  ) => replies(workspaceId, conversationId, rootId),
  activity: (workspaceId: WorkspaceRef, tab?: ActivityTab) =>
    activity(workspaceId, tab),
  threads: within("threads"),
  emoji: within("emoji"),
  scheduled: within("scheduled"),
  drafts: within("drafts"),
  sent: within("sent"),
  later: (workspaceId: WorkspaceRef, state?: LaterState) =>
    later(workspaceId, state),
  activityDone: within("activity-done"),
  directory: (
    workspaceId: WorkspaceRef,
    kind?: "channels" | "people" | "usergroups"
  ) => directory(workspaceId, kind),
  conversationMembers: within("conversation-members"),
  profile: within("profile"),
  search: within("search"),
  huddles: within("huddles"),
  conversationFiles: within("conversation-files"),
  bookmarks: within("bookmarks"),
  canvas: within("canvas"),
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
export const isMessagesKey = isScope(MESSAGES);
export const isActivityKey = isScope(ACTIVITY);

export const isWorkspaceKey = (
  queryKey: QueryKey,
  workspaceId: ChatWorkspaceId
) => queryKey[0] === ROOT && queryKey[1] === workspaceId;
