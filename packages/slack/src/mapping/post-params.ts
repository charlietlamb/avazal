import type { RichText } from "@avazal/schema/chat-rich-text";
import { fallbackText } from "./fallback-text";
import { toRichTextBlock } from "./to-rich-text-block";

export interface PostTarget {
  readonly broadcast: boolean;
  readonly content: RichText;
  readonly threadRootId?: string | undefined;
}

export const messageParams = (content: RichText) => ({
  text: fallbackText(content),
  blocks:
    content.blocks.length === 0
      ? undefined
      : JSON.stringify([toRichTextBlock(content)]),
});

export const threadParams = (target: Omit<PostTarget, "content">) => ({
  thread_ts: target.threadRootId,
  reply_broadcast:
    target.threadRootId !== undefined && target.broadcast ? true : undefined,
});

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
