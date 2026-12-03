import type { SearchSort, SearchType } from "@avazal/schema/chat/api/search";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { LaterState } from "@avazal/schema/chat/messages/saved";
import type { WorkspaceFeatures } from "@avazal/schema/workspace-features";
import {
  type DateFilter,
  NO_FILTERS,
  type SearchFilters,
} from "@/chat/search/search-filters";
import type { PaneId } from "@/objects/object-pane-search";

export const ACTIVITY_TABS = ["unread", "dms", "all"] as const;
export type ShownActivityTab = (typeof ACTIVITY_TABS)[number];

export const DIRECTORY_TABS = [
  "people",
  "channels",
  "groups",
  "external",
] as const;
export type DirectoryTab = (typeof DIRECTORY_TABS)[number];

export const DETAILS_TABS = [
  "about",
  "members",
  "settings",
  "apps",
  "automations",
] as const;
export type DetailsTab = (typeof DETAILS_TABS)[number];

export const DRAFTS_TABS = ["drafts", "scheduled", "sent"] as const;
export type DraftsTab = (typeof DRAFTS_TABS)[number];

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
      readonly threadId?: ExternalId;
    }
  | { readonly kind: "drafts"; readonly tab: DraftsTab }
  | { readonly kind: "owed" }
  | { readonly kind: "later"; readonly state: LaterState }
  | { readonly kind: "huddles" }
  | { readonly kind: "directory"; readonly tab: DirectoryTab }
  | {
      readonly kind: "search";
      readonly query: string;
      readonly type: SearchType;
      readonly filters: SearchFilters;
    }
  | {
      readonly kind: "conversation";
      readonly conversationId: ConversationId;
      readonly threadId: ExternalId | null;
      readonly messageId?: ExternalId;
    };

export const VIEWS = [
  "directory",
  "search",
  "drafts",
  "owed",
  "later",
  "huddles",
] as const;
type ViewParam = (typeof VIEWS)[number];

export type SearchView = Extract<ChatView, { readonly kind: "search" }>;

export const searchView = (query = ""): SearchView => ({
  kind: "search",
  query,
  type: "all",
  filters: NO_FILTERS,
});

export interface ChatSearch {
  readonly box?: DraftsTab;
  readonly comments?: string;
  readonly conversation?: ConversationId;
  readonly date?: DateFilter;
  readonly details?: DetailsTab;
  readonly dir?: DirectoryTab;
  readonly error?: string;
  readonly from?: ExternalId;
  readonly full?: true;
  readonly in?: ConversationId;
  readonly item?: string;
  readonly later?: LaterState;
  readonly message?: ExternalId;
  readonly open?: ConversationId;
  readonly pane?: PaneId;
  readonly panel?: string;
  readonly profile?: ExternalId;
  readonly q?: string;
  readonly sort?: SearchSort;
  readonly tab?: ShownActivityTab;
  readonly thread?: ExternalId;
  readonly type?: SearchType;
  readonly view?: ViewParam;
  readonly workspace?: ChatWorkspaceId;
}

export type ChatSearchInput = {
  readonly [Key in keyof ChatSearch]?: unknown;
};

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
    case "huddles":
      return { kind: "huddles" };
    case "owed":
      return { kind: "owed" };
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
        type: search.type ?? "all",
        filters: {
          from: search.from ?? null,
          in: search.in ?? null,
          date: search.date ?? null,
          sort: search.sort ?? "relevant",
        },
      };
    default:
      return {
        kind: "activity",
        tab: search.tab ?? "unread",
        ...(search.open ? { conversationId: search.open } : {}),
        ...(search.open && search.thread ? { threadId: search.thread } : {}),
      };
  }
};

export const HOME_VIEW: ChatView = { kind: "activity", tab: "unread" };

export const gatedView = (
  view: ChatView,
  features: Pick<WorkspaceFeatures, "assistant"> | undefined
): ChatView =>
  view.kind === "owed" && features?.assistant === false ? HOME_VIEW : view;

export const messageAnchor = (view: ChatView) =>
  view.kind === "conversation" && view.messageId
    ? (view.threadId ?? view.messageId)
    : undefined;
