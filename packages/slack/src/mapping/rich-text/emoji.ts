import type { ChatChange } from "@avazal/chat/domain/changes";
import type { ChatEmoji } from "@avazal/schema/chat/chat";

const ALIAS = "alias:";

export const chatEmoji = (name: string, value: string): ChatEmoji =>
  value.startsWith(ALIAS)
    ? { name, url: null, aliasFor: value.slice(ALIAS.length) }
    : { name, url: value, aliasFor: null };

export const emojiChanges = (
  emoji: Readonly<Record<string, string>>
): readonly ChatChange[] => [
  {
    _tag: "EmojiChanged",
    added: Object.entries(emoji).map(([name, value]) => chatEmoji(name, value)),
    removed: [],
  },
];
