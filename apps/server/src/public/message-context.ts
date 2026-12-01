import type { ThreadPage } from "@avazal/schema/chat/api/read";
import type { Member } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  plainRichText,
  type RichText,
} from "@avazal/schema/chat/messages/rich-text";
import { richTextMarkdown } from "@avazal/schema/chat/messages/rich-text-markdown";
import type {
  MessageContext,
  PublicMessage,
} from "@avazal/schema/public/messages";
import { Array as Arr } from "effect";

export const withMarkdown = (members: readonly Member[]) => {
  const names = new Map(
    members.map((member) => [member.externalId, member.name])
  );
  return (message: ChatMessage): PublicMessage => ({
    ...message,
    markdown: richTextMarkdown(message.content, (id) => names.get(id)),
  });
};

export const contentOf = (body: {
  readonly text?: string;
  readonly content?: RichText;
}): RichText => body.content ?? plainRichText(body.text ?? "");

export const optionalContentOf = (body: {
  readonly text?: string;
  readonly content?: RichText;
}): RichText | null =>
  body.text === undefined && body.content === undefined
    ? null
    : contentOf(body);

export const threadRootOf = (message: ChatMessage): ExternalId | null =>
  message.thread?.rootId ?? null;

export const messageContext = (
  page: ThreadPage,
  thread: ThreadPage | null
): MessageContext => {
  const members = Arr.dedupeWith(
    [...page.members, ...(thread?.members ?? [])],
    (a, b) => a.workspaceId === b.workspaceId && a.externalId === b.externalId
  );
  const markdown = withMarkdown(members);
  return {
    message: markdown(page.root),
    thread:
      thread === null
        ? null
        : {
            root: markdown(thread.root),
            replies: thread.replies.map(markdown),
          },
    members,
  };
};
