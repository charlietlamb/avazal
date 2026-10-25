import { ConversationId } from "@avazal/schema/chat-ids";
import { Option, Schema } from "effect";

export const MAX_CHAT_TABS = 12;

const decodeTabs = Schema.decodeUnknownOption(
  Schema.parseJson(Schema.Array(ConversationId))
);

export const parseTabs = (
  stored: string | null,
  fallback: readonly ConversationId[]
): readonly ConversationId[] =>
  stored === null
    ? fallback
    : Option.getOrElse(decodeTabs(stored), () => fallback);

export const withTab = (
  tabs: readonly ConversationId[],
  id: ConversationId
): readonly ConversationId[] =>
  tabs.includes(id) ? tabs : [...tabs, id].slice(-MAX_CHAT_TABS);

export const withoutTab = (
  tabs: readonly ConversationId[],
  id: ConversationId
): readonly ConversationId[] => tabs.filter((tab) => tab !== id);

export const neighbourOf = (
  tabs: readonly ConversationId[],
  id: ConversationId
): ConversationId | null => {
  const index = tabs.indexOf(id);
  return tabs[index + 1] ?? tabs[index - 1] ?? null;
};
