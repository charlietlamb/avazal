import { ActivityTab } from "@avazal/schema/chat-api";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { Option, Schema } from "effect";

export const ACTIVITY_TABS = ["all", "dms", "mentions", "threads"] as const;
export type ShownActivityTab = (typeof ACTIVITY_TABS)[number];

export type ChatView =
  | { readonly kind: "activity"; readonly tab: ShownActivityTab }
  | { readonly kind: "threads" }
  | {
      readonly kind: "conversation";
      readonly conversationId: ConversationId;
      readonly threadId: ExternalId | null;
    };

export interface ChatSearch {
  readonly conversation?: ConversationId;
  readonly tab?: ShownActivityTab;
  readonly thread?: ExternalId;
  readonly view?: "threads";
}

export interface ChatSearchInput {
  readonly conversation?: unknown;
  readonly tab?: unknown;
  readonly thread?: unknown;
  readonly view?: unknown;
}

const decodeConversation = Schema.decodeUnknownOption(ConversationId);
const decodeThread = Schema.decodeUnknownOption(ExternalId);
const decodeTab = Schema.decodeUnknownOption(
  ActivityTab.pipe(Schema.filter((tab) => tab !== "reactions"))
);

const isShown = (tab: ActivityTab): tab is ShownActivityTab =>
  ACTIVITY_TABS.some((shown) => shown === tab);

export const validateChatSearch = (search: ChatSearchInput): ChatSearch => {
  const conversation = Option.getOrUndefined(
    decodeConversation(search.conversation)
  );
  const thread = Option.getOrUndefined(decodeThread(search.thread));
  const tab = Option.getOrUndefined(
    decodeTab(search.tab).pipe(Option.filter(isShown))
  );
  return {
    ...(conversation ? { conversation } : {}),
    ...(conversation && thread ? { thread } : {}),
    ...(!conversation && search.view === "threads"
      ? { view: "threads" as const }
      : {}),
    ...(!conversation && tab && tab !== "all" ? { tab } : {}),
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
  return search.view === "threads"
    ? { kind: "threads" }
    : { kind: "activity", tab: search.tab ?? "all" };
};

const CLEARED = {
  conversation: undefined,
  thread: undefined,
  view: undefined,
  tab: undefined,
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
    default:
      return { ...CLEARED, tab: view.tab === "all" ? undefined : view.tab };
  }
};

export const patchChatSearch =
  (view: ChatView) =>
  <Search extends object>(prev: Search) => ({ ...prev, ...searchFor(view) });
