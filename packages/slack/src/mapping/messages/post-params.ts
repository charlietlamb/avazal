import type { Persona } from "@avazal/schema/agents/identity";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { fallbackText } from "../mrkdwn/fallback-text";
import { toRichTextBlock } from "../rich-text/to-rich-text-block";

export interface PostTarget {
  readonly broadcast: boolean;
  readonly content: RichText;
  readonly threadRootId?: string | undefined;
}

export const messageBlocks = (content: RichText): readonly unknown[] =>
  content.blocks.length === 0 ? [] : [toRichTextBlock(content)];

export const messageParams = (content: RichText) => {
  const blocks = messageBlocks(content);
  return {
    text: fallbackText(content),
    blocks: blocks.length === 0 ? undefined : JSON.stringify(blocks),
  };
};

export const personaParams = (persona: Persona | undefined) =>
  persona === undefined
    ? {}
    : { username: persona.name, icon_url: persona.avatarUrl };

export const threadParams = (target: Omit<PostTarget, "content">) => ({
  thread_ts: target.threadRootId,
  reply_broadcast:
    target.threadRootId !== undefined && target.broadcast ? true : undefined,
});

export const unfurlParams = ({ unfurl }: { readonly unfurl?: boolean }) =>
  unfurl === false ? { unfurl_links: false, unfurl_media: false } : {};

export const postMessageForm = (
  channel: string,
  target: PostTarget,
  clientMessageId: string
): Readonly<Record<string, string>> =>
  Object.fromEntries(
    Object.entries({
      channel,
      ...messageParams(target.content),
      ...threadParams(target),
      client_msg_id: clientMessageId,
    }).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, String(value)]]
    )
  );
