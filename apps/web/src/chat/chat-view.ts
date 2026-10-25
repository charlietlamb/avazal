import { ActivityTab } from "@avazal/schema/chat-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { SearchType } from "@avazal/schema/chat-search-api";
import { Option, Schema } from "effect";

export const ACTIVITY_TABS = ["all", "dms", "mentions", "threads"] as const;
export type ShownActivityTab = (typeof ACTIVITY_TABS)[number];

export const DIRECTORY_TABS = [
  "people",
  "channels",
  "groups",
  "external",
] as const;
export type DirectoryTab = (typeof DIRECTORY_TABS)[number];

export const DETAILS_TABS = ["about", "members", "settings"] as const;
export type DetailsTab = (typeof DETAILS_TABS)[number];

export type ChatView =
  | { readonly kind: "activity"; readonly tab: ShownActivityTab }
  | { readonly kind: "threads" }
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
    };

export interface ChatSearch {
  readonly conversation?: ConversationId;
  readonly details?: DetailsTab;
  readonly dir?: DirectoryTab;
  readonly profile?: ExternalId;
  readonly q?: string;
  readonly tab?: ShownActivityTab;
  readonly thread?: ExternalId;
  readonly type?: SearchType;
  readonly view?: "threads" | "directory" | "search";
  readonly workspace?: ChatWorkspaceId;
}

export interface ChatSearchInput {
  readonly conversation?: unknown;
  readonly details?: unknown;
  readonly dir?: unknown;
  readonly profile?: unknown;
  readonly q?: unknown;
  readonly tab?: unknown;
  readonly thread?: unknown;
  readonly type?: unknown;
  readonly view?: unknown;
  readonly workspace?: unknown;
}

const decodeWorkspace = Schema.decodeUnknownOption(ChatWorkspaceId);
const decodeConversation = Schema.decodeUnknownOption(ConversationId);
const decodeExternal = Schema.decodeUnknownOption(ExternalId);
const decodeTab = Schema.decodeUnknownOption(
  ActivityTab.pipe(Schema.filter((tab) => tab !== "reactions"))
);
const decodeDirectoryTab = Schema.decodeUnknownOption(
  Schema.Literal(...DIRECTORY_TABS)
);
const decodeDetailsTab = Schema.decodeUnknownOption(
  Schema.Literal(...DETAILS_TABS)
);
const decodeSearchType = Schema.decodeUnknownOption(SearchType);
const decodeView = Schema.decodeUnknownOption(
  Schema.Literal("threads", "directory", "search")
);
const decodeQuery = Schema.decodeUnknownOption(Schema.String);

const isShown = (tab: ActivityTab): tab is ShownActivityTab =>
  ACTIVITY_TABS.some((shown) => shown === tab);

const viewParams = (search: ChatSearchInput): ChatSearch => {
  const view = Option.getOrUndefined(decodeView(search.view));
  switch (view) {
    case "threads":
      return { view };
    case "directory": {
      const dir = Option.getOrUndefined(decodeDirectoryTab(search.dir));
      return { view, ...(dir && dir !== "people" ? { dir } : {}) };
    }
    case "search": {
      const q = Option.getOrElse(decodeQuery(search.q), () => "");
      const type = Option.getOrUndefined(decodeSearchType(search.type));
      return {
        view,
        ...(q === "" ? {} : { q }),
        ...(type && type !== "messages" ? { type } : {}),
      };
    }
    default: {
      const tab = Option.getOrUndefined(
        decodeTab(search.tab).pipe(Option.filter(isShown))
      );
      return tab && tab !== "all" ? { tab } : {};
    }
  }
};

const conversationParams = (
  conversation: ConversationId,
  search: ChatSearchInput
): ChatSearch => {
  const thread = Option.getOrUndefined(decodeExternal(search.thread));
  const details = Option.getOrUndefined(decodeDetailsTab(search.details));
  return {
    conversation,
    ...(thread ? { thread } : {}),
    ...(details ? { details } : {}),
  };
};

export const validateChatSearch = (search: ChatSearchInput): ChatSearch => {
  const conversation = Option.getOrUndefined(
    decodeConversation(search.conversation)
  );
  const workspace = Option.getOrUndefined(decodeWorkspace(search.workspace));
  const profile = Option.getOrUndefined(decodeExternal(search.profile));
  return {
    ...(workspace ? { workspace } : {}),
    ...(conversation
      ? conversationParams(conversation, search)
      : viewParams(search)),
    ...(profile ? { profile } : {}),
  };
};

export const chatView = (search: ChatSearch): ChatView => {
  if (search.conversation) {
    return {
      kind: "conversation",
      conversationId: search.conversation,
      threadId: search.thread ?? null,
    };
  }
  switch (search.view) {
    case "threads":
      return { kind: "threads" };
    case "directory":
      return { kind: "directory", tab: search.dir ?? "people" };
    case "search":
      return {
        kind: "search",
        query: search.q ?? "",
        type: search.type ?? "messages",
      };
    default:
      return { kind: "activity", tab: search.tab ?? "all" };
  }
};

const CLEARED = {
  conversation: undefined,
  thread: undefined,
  details: undefined,
  view: undefined,
  tab: undefined,
  dir: undefined,
  q: undefined,
  type: undefined,
} as const;

export const searchFor = (view: ChatView): ChatSearch => {
  switch (view.kind) {
    case "conversation":
      return {
        ...CLEARED,
        conversation: view.conversationId,
        thread: view.threadId ?? undefined,
      };
    case "threads":
      return { ...CLEARED, view: "threads" };
    case "directory":
      return {
        ...CLEARED,
        view: "directory",
        dir: view.tab === "people" ? undefined : view.tab,
      };
    case "search":
      return {
        ...CLEARED,
        view: "search",
        q: view.query === "" ? undefined : view.query,
        type: view.type === "messages" ? undefined : view.type,
      };
    default:
      return { ...CLEARED, tab: view.tab === "all" ? undefined : view.tab };
  }
};

export const patchChatSearch =
  (view: ChatView) =>
  <Search extends object>(prev: Search) => ({ ...prev, ...searchFor(view) });

export const detailsSearch =
  (details: DetailsTab | null) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    details: details ?? undefined,
  });

export const profileSearch =
  (profile: ExternalId | null) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    profile: profile ?? undefined,
  });

export const workspaceSearch =
  (workspace: ChatWorkspaceId) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    ...searchFor({ kind: "activity", tab: "all" }),
    profile: undefined,
    workspace,
  });
