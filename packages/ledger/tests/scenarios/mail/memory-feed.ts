import { Effect, Layer, Stream } from "effect";
import { GmailFeed } from "../../../src/sources/gmail/gmail-feed";
import type { FeedMessage } from "../../../src/sources/gmail/gmail-message";

const mailboxes = new Map<string, FeedMessage[]>();

export const deliverMail = (
  mailboxId: string,
  messages: readonly FeedMessage[]
) =>
  Effect.sync(() => {
    mailboxes.set(mailboxId, [
      ...(mailboxes.get(mailboxId) ?? []),
      ...messages,
    ]);
  });

const order = (message: FeedMessage) => `${message.sentAt}|${message.id}`;

export const MemoryGmailFeed = Layer.succeed(
  GmailFeed,
  GmailFeed.of({
    mailboxes: () => Effect.succeed([]),
    page: ({ mailboxId, after, limit, since }) =>
      Effect.sync(() => {
        const from = after === null ? "" : `${after.at}|${after.id}`;
        const messages = (mailboxes.get(mailboxId) ?? [])
          .filter((message) => new Date(message.sentAt) >= since)
          .filter((message) => order(message) > from)
          .toSorted((a, b) => order(a).localeCompare(order(b)))
          .slice(0, limit);
        const last = messages.at(-1);
        return {
          messages,
          next: last === undefined ? after : { at: last.sentAt, id: last.id },
        };
      }),
    changed: Stream.never,
  })
);
