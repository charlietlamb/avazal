import {
  type Inline,
  plainText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { type ExportRow, isSlackTs } from "./row";
import type { Scrubber } from "./scrub";

export interface SourceMessage {
  readonly appExternalId: string | null;
  readonly authorExternalId: string | null;
  readonly content: RichText;
  readonly conversationId: string;
  readonly externalId: string;
  readonly threadRootId: string | null;
}

const showUrl = <I extends Inline>(inline: I): I =>
  inline._tag === "Link" &&
  inline.text !== undefined &&
  inline.text !== inline.url
    ? { ...inline, text: `${inline.text} (${inline.url})` }
    : inline;

const withUrls = (content: RichText): RichText => ({
  blocks: content.blocks.map((block) => {
    switch (block._tag) {
      case "List":
        return {
          ...block,
          items: block.items.map((item) => item.map(showUrl)),
        };
      case "Code":
        return { ...block, inlines: block.inlines.map(showUrl) };
      default:
        return { ...block, inlines: block.inlines.map(showUrl) };
    }
  }),
});

export const toRows = (
  messages: readonly SourceMessage[],
  channelOf: ReadonlyMap<string, string>,
  { pseudonymOf, scrub }: Pick<Scrubber, "pseudonymOf" | "scrub">
): ExportRow[] =>
  messages.flatMap((message) => {
    const text = scrub(
      plainText(withUrls(message.content), pseudonymOf).trim()
    );
    const author = message.authorExternalId ?? message.appExternalId;
    const channel = channelOf.get(message.conversationId);
    const threadTs =
      message.threadRootId === message.externalId ? null : message.threadRootId;
    const valid =
      isSlackTs(message.externalId) &&
      (threadTs === null || isSlackTs(threadTs));
    return text === "" || author === null || channel === undefined || !valid
      ? []
      : [
          {
            ts: message.externalId,
            thread_ts: threadTs,
            channel,
            author: pseudonymOf(author),
            text,
          },
        ];
  });
