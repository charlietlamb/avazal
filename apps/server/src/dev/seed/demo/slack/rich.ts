import {
  id,
  link,
  mention,
  paragraph,
  t,
} from "@avazal/fixtures/chat-board-builders";
import {
  CHANNELS,
  type ChannelKey,
  MEMBERS,
  PULLS,
  type PullKey,
  pullUrl,
} from "@avazal/fixtures/story";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";

const TOKEN = /(@\w+|\{pr:\w+\}|\{ch:\w+\}|`[^`]+`|\*[^*]+\*)/;

const inlineOf = (part: string): Inline => {
  if (part === "@here") {
    return { _tag: "Broadcast", range: "here" };
  }
  if (part.startsWith("@") && part.slice(1) in MEMBERS) {
    return mention(MEMBERS[part.slice(1) as keyof typeof MEMBERS]);
  }
  if (part.startsWith("{pr:")) {
    const pull = PULLS[part.slice(4, -1) as PullKey];
    return link(pullUrl(pull.number), `#${pull.number}`);
  }
  if (part.startsWith("{ch:")) {
    return {
      _tag: "ConversationMention",
      conversationExternalId: id(CHANNELS[part.slice(4, -1) as ChannelKey]),
    };
  }
  if (part.startsWith("`")) {
    return t(part.slice(1, -1), { code: true });
  }
  if (part.startsWith("*")) {
    return t(part.slice(1, -1), { bold: true });
  }
  return t(part);
};

export const richOf = (text: string): RichText =>
  paragraph(...text.split(TOKEN).filter(Boolean).map(inlineOf));
