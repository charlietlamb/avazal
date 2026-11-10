import type { SearchType } from "@avazal/schema/chat/api/search";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { LaterState } from "@avazal/schema/chat/messages/saved";
import type { PaneId } from "@/objects/object-pane-search";

export const ACTIVITY_TABS = [
  "unread",
  "mentions",
  "dms",
  "threads",
  "all",
] as const;
export type ShownActivityTab = (typeof ACTIVITY_TABS)[number];
export type FeedTab = Exclude<ShownActivityTab, "unread">;

export const DIRECTORY_TABS = [
  "people",
  "channels",
  "groups",
  "external",
] as const;
export type DirectoryTab = (typeof DIRECTORY_TABS)[number];

export const DETAILS_TABS = ["about", "members", "settings"] as const;
export type DetailsTab = (typeof DETAILS_TABS)[number];

export const DRAFTS_TABS = ["drafts", "scheduled", "sent"] as const;
export type DraftsTab = (typeof DRAFTS_TABS)[number];

export const PREFERENCES_PAGES = ["notifications"] as const;
export type PreferencesPage = (typeof PREFERENCES_PAGES)[number];

export type ConversationPanel =
  | { readonly kind: "messages" }
  | { readonly kind: "files" }
  | { readonly kind: "canvas"; readonly fileId: ExternalId }
  | { readonly kind: "list"; readonly fileId: ExternalId };

export type ChatView =
  | {
      readonly kind: "activity";
      readonly tab: ShownActivityTab;
      readonly conversationId?: ConversationId;
    }
  | { readonly kind: "threads" }
  | { readonly kind: "drafts"; readonly tab: DraftsTab }
  | { readonly kind: "later"; readonly state: LaterState }
  | { readonly kind: "huddles" }
  | { readonly kind: "directory"; readonly tab: DirectoryTab }
  | {
      readonly kind: "search";
      readonly query: string;
      readonly type: SearchType;
    }
  | {
      readonly kind: "conversation";
      readonly conversationId: ConversationId;
      readonly threadId: ExternalId | null;
      readonly messageId?: ExternalId;
    };

export const VIEWS = [
  "threads",
  "directory",
  "search",
  "drafts",
  "later",
  "huddles",
] as const;
type ViewParam = (typeof VIEWS)[number];

export interface ChatSearch {
  readonly box?: DraftsTab;
  readonly conversation?: ConversationId;
  readonly details?: DetailsTab;
  readonly dir?: DirectoryTab;
  readonly error?: string;
  readonly item?: string;
  readonly later?: LaterState;
  readonly message?: ExternalId;
  readonly open?: ConversationId;
  readonly pane?: PaneId;
  readonly panel?: string;
  readonly prefs?: PreferencesPage;
  readonly profile?: ExternalId;
  readonly q?: string;
  readonly tab?: ShownActivityTab;
  readonly thread?: ExternalId;
  readonly type?: SearchType;
  readonly view?: ViewParam;
  readonly workspace?: ChatWorkspaceId;
}

export type ChatSearchInput = {
  readonly [Key in keyof ChatSearch]?: unknown;
};

export const activityTabOf = (view: ChatView): FeedTab =>
  view.kind === "activity" && view.tab !== "unread" ? view.tab : "all";

export const chatView = (search: ChatSearch): ChatView => {
  if (search.conversation) {
    return {
      kind: "conversation",
      conversationId: search.conversation,
      threadId: search.thread ?? null,
      ...(search.message ? { messageId: search.message } : {}),
    };
  }
  switch (search.view) {
    case "threads":
      return { kind: "threads" };
    case "huddles":
      return { kind: "huddles" };
    case "drafts":
      return { kind: "drafts", tab: search.box ?? "drafts" };
    case "later":
      return { kind: "later", state: search.later ?? "in_progress" };
    case "directory":
      return { kind: "directory", tab: search.dir ?? "people" };
    case "search":
      return {
        kind: "search",
        query: search.q ?? "",
        type: search.type ?? "messages",
      };
    default:
      return {
        kind: "activity",
        tab: search.tab ?? "unread",
        ...(search.open ? { conversationId: search.open } : {}),
      };
  }
};

export const messageAnchor = (view: ChatView) =>
  view.kind === "conversation" && view.messageId
    ? (view.threadId ?? view.messageId)
    : undefined;
