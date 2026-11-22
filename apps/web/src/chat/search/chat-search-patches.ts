import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Option, Schema } from "effect";
import type {
  ChatSearch,
  ChatView,
  ConversationPanel,
  DetailsTab,
  PreferencesPage,
} from "@/chat/view/chat-view";

const decodeExternal = Schema.decodeUnknownOption(ExternalId);

const CLEARED = {
  conversation: undefined,
  item: undefined,
  message: undefined,
  thread: undefined,
  details: undefined,
  panel: undefined,
  box: undefined,
  later: undefined,
  view: undefined,
  tab: undefined,
  open: undefined,
  dir: undefined,
  q: undefined,
  type: undefined,
  from: undefined,
  in: undefined,
  date: undefined,
  sort: undefined,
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
        pane: undefined,
      };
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
        type: view.type === "all" ? undefined : view.type,
        from: view.filters.from ?? undefined,
        in: view.filters.in ?? undefined,
        date: view.filters.date ?? undefined,
        sort: view.filters.sort === "relevant" ? undefined : view.filters.sort,
      };
    default:
      return {
        ...CLEARED,
        tab: view.tab === "unread" ? undefined : view.tab,
        open: view.conversationId,
        thread: view.threadId,
      };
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
  ): Omit<Search, "thread" | "profile" | "pane"> &
    Pick<ChatSearch, "thread" | "profile" | "pane"> => ({
    ...prev,
    profile: profile ?? undefined,
    thread: undefined,
    pane: undefined,
  });

export const workspaceSearch =
  (workspace: ChatWorkspaceId) =>
  <Search extends object>(prev: Search) => ({
    ...prev,
    ...searchFor({ kind: "activity", tab: "unread" }),
    profile: undefined,
    pane: undefined,
    workspace,
  });

const PANEL_FILE = /^(canvas|list):(.+)$/;

export const conversationPanel = (search: {
  readonly panel?: unknown;
}): ConversationPanel => {
  const raw = typeof search.panel === "string" ? search.panel : "";
  if (raw === "files") {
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

export const panelParam = (panel: ConversationPanel): string | undefined => {
  switch (panel.kind) {
    case "messages":
      return;
    case "files":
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
