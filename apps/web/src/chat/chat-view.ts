import { ActivityTab } from "@avazal/schema/chat-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { LaterState } from "@avazal/schema/chat-saved";
import { SearchType } from "@avazal/schema/chat-search-api";
import { Option, Schema } from "effect";
import {
  type CrossLink,
  crossLinkPath,
  parseCrossLinkPath,
} from "@/chat/cross-link";

export const ACTIVITY_TABS = ["all", "dms", "mentions", "threads"] as const;
export type ShownActivityTab = (typeof ACTIVITY_TABS)[number];

export const DIRECTORY_TABS = [
  "people",
  "channels",
  "groups",
  "external",
] as const;
export type DirectoryTab = (typeof DIRECTORY_TABS)[number];

const DETAILS_TABS = ["about", "members", "settings"] as const;
export type DetailsTab = (typeof DETAILS_TABS)[number];

const DRAFTS_TABS = ["drafts", "scheduled", "sent"] as const;
export type DraftsTab = (typeof DRAFTS_TABS)[number];

const PREFERENCES_PAGES = ["notifications"] as const;
export type PreferencesPage = (typeof PREFERENCES_PAGES)[number];

export type ConversationPanel =
  | { readonly kind: "messages" }
  | { readonly kind: "files" }
  | { readonly kind: "pins" }
  | { readonly kind: "canvas"; readonly fileId: ExternalId }
  | { readonly kind: "list"; readonly fileId: ExternalId };

export type ChatView =
  | { readonly kind: "activity"; readonly tab: ShownActivityTab }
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

const VIEWS = [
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
  readonly later?: LaterState;
  readonly linked?: string;
  readonly message?: ExternalId;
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

export interface ChatSearchInput {
  readonly box?: unknown;
  readonly conversation?: unknown;
  readonly details?: unknown;
  readonly dir?: unknown;
  readonly error?: unknown;
  readonly later?: unknown;
  readonly linked?: unknown;
  readonly message?: unknown;
  readonly panel?: unknown;
  readonly prefs?: unknown;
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
const decodeView = Schema.decodeUnknownOption(Schema.Literal(...VIEWS));
const decodeDraftsTab = Schema.decodeUnknownOption(
  Schema.Literal(...DRAFTS_TABS)
);
const decodeLaterState = Schema.decodeUnknownOption(LaterState);
const decodePreferences = Schema.decodeUnknownOption(
  Schema.Literal(...PREFERENCES_PAGES)
);
const decodeQuery = Schema.decodeUnknownOption(Schema.String);

const isShown = (tab: ActivityTab): tab is ShownActivityTab =>
  ACTIVITY_TABS.some((shown) => shown === tab);

const viewParams = (search: ChatSearchInput): ChatSearch => {
  const view = Option.getOrUndefined(decodeView(search.view));
  switch (view) {
    case "threads":
    case "huddles":
      return { view };
    case "drafts": {
      const box = Option.getOrUndefined(decodeDraftsTab(search.box));
      return { view, ...(box && box !== "drafts" ? { box } : {}) };
    }
    case "later": {
      const later = Option.getOrUndefined(decodeLaterState(search.later));
      return { view, ...(later && later !== "in_progress" ? { later } : {}) };
    }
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
  const message = Option.getOrUndefined(decodeExternal(search.message));
  const details = Option.getOrUndefined(decodeDetailsTab(search.details));
  const panel = panelParam(conversationPanel({ panel: search.panel }));
  return {
    conversation,
    ...(thread ? { thread } : {}),
    ...(message ? { message } : {}),
    ...(details ? { details } : {}),
    ...(panel ? { panel } : {}),
  };
};

export const validateChatSearch = (search: ChatSearchInput): ChatSearch => {
  const conversation = Option.getOrUndefined(
    decodeConversation(search.conversation)
  );
  const workspace = Option.getOrUndefined(decodeWorkspace(search.workspace));
  const profile = Option.getOrUndefined(decodeExternal(search.profile));
  const prefs = Option.getOrUndefined(decodePreferences(search.prefs));
  const link = parseCrossLinkPath(search.linked);
  const error = Option.getOrUndefined(
    decodeQuery(search.error).pipe(Option.filter((code) => code !== ""))
  );
  return {
    ...(workspace ? { workspace } : {}),
    ...(conversation
      ? conversationParams(conversation, {
          ...search,
          thread: profile || link ? undefined : search.thread,
        })
      : viewParams(search)),
    ...(profile ? { profile } : {}),
    ...(link === null || profile ? {} : { linked: crossLinkPath(link) }),
    ...(prefs ? { prefs } : {}),
    ...(error ? { error } : {}),
  };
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
      return { kind: "activity", tab: search.tab ?? "all" };
  }
};

const CLEARED = {
  conversation: undefined,
  message: undefined,
  thread: undefined,
  details: undefined,
  panel: undefined,
  box: undefined,
  later: undefined,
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
        message: view.messageId,
        profile: undefined,
        linked: undefined,
      };
    case "threads":
    case "huddles":
      return { ...CLEARED, view: view.kind };
    case "drafts":
      return {
        ...CLEARED,
        view: "drafts",
        box: view.tab === "drafts" ? undefined : view.tab,
      };
    case "later":
      return {
        ...CLEARED,
        view: "later",
        later: view.state === "in_progress" ? undefined : view.state,
      };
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
  <Search extends object>(
    prev: Search
  ): Omit<Search, "thread" | "profile" | "linked"> &
    Pick<ChatSearch, "thread" | "profile" | "linked"> => ({
    ...prev,
    profile: profile ?? undefined,
    thread: undefined,
    linked: undefined,
  });

export const linkedSearch =
  (link: CrossLink | null) =>
  <Search extends object>(
    prev: Search
  ): Omit<Search, "thread" | "profile" | "linked"> &
    Pick<ChatSearch, "thread" | "profile" | "linked"> => ({
    ...prev,
    linked: link === null ? undefined : crossLinkPath(link),
    thread: undefined,
    profile: undefined,
  });

export const workspaceSearch =
  (workspace: ChatWorkspaceId) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    ...searchFor({ kind: "activity", tab: "all" }),
    profile: undefined,
    linked: undefined,
    workspace,
  });

const PANEL_FILE = /^(canvas|list):(.+)$/;

export const conversationPanel = (search: {
  readonly panel?: unknown;
}): ConversationPanel => {
  const raw = typeof search.panel === "string" ? search.panel : "";
  if (raw === "files" || raw === "pins") {
    return { kind: raw };
  }
  const match = PANEL_FILE.exec(raw);
  const fileId = Option.getOrUndefined(decodeExternal(match?.[2]));
  if (match?.[1] === "canvas" && fileId) {
    return { kind: "canvas", fileId };
  }
  if (match?.[1] === "list" && fileId) {
    return { kind: "list", fileId };
  }
  return { kind: "messages" };
};

const panelParam = (panel: ConversationPanel): string | undefined => {
  switch (panel.kind) {
    case "messages":
      return;
    case "files":
    case "pins":
      return panel.kind;
    default:
      return `${panel.kind}:${panel.fileId}`;
  }
};

export const panelSearch =
  (panel: ConversationPanel) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    panel: panelParam(panel),
  });

export const preferencesSearch =
  (prefs: PreferencesPage | null) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    prefs: prefs ?? undefined,
  });

export const messageAnchor = (view: ChatView) =>
  view.kind === "conversation" && view.messageId
    ? (view.threadId ?? view.messageId)
    : undefined;
