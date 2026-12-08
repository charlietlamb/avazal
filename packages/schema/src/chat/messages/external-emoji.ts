import { Schema } from "effect";
import type { ChatMessage } from "./message";
import { blockInlines } from "./rich-text";

const CDN =
  /^https:\/\/emoji\.slack-edge\.com\/([TE][A-Z0-9]+)\/([a-z0-9_+-]+)\/[a-zA-Z0-9_-]+\.(?:png|gif|jpe?g|webp)$/;
export const ExternalEmojiName = Schema.String.pipe(
  Schema.pattern(/^[a-z0-9_+-]{1,100}$/)
);
export const SlackEmojiUrl = Schema.String.pipe(
  Schema.maxLength(512),
  Schema.pattern(CDN)
);

const isEmojiName = Schema.is(ExternalEmojiName);
const isEmojiUrl = Schema.is(SlackEmojiUrl);

export const isExternalSlackEmoji = (
  workspace: string,
  name: string,
  url: string
) => {
  if (!(isEmojiName(name) && isEmojiUrl(url))) {
    return false;
  }
  const match = CDN.exec(url);
  return match !== null && match[1] !== workspace && match[2] === name;
};

export const hasMessageEmoji = (
  message: Pick<ChatMessage, "content" | "deletedAt" | "restricted"> & {
    readonly reactions: readonly {
      readonly emoji: string;
      readonly url?: string | null;
    }[];
  },
  name: string,
  url: string
) =>
  message.deletedAt === null &&
  message.restricted === null &&
  (message.reactions.some(
    (reaction) => reaction.emoji === name && reaction.url === url
  ) ||
    message.content.blocks.some((block) =>
      blockInlines(block).some(
        (inline) =>
          inline._tag === "Emoji" && inline.name === name && inline.url === url
      )
    ));
