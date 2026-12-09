import { Context, Effect, Layer, Stream } from "effect";
import type { GmailBoundary } from "../../triggers/gmail-arm";
import type { FeedMessage } from "./gmail-message";

export interface FeedCursor {
  readonly at: string;
  readonly id: string;
}

export interface FeedPage {
  readonly messages: readonly FeedMessage[];
  readonly next: FeedCursor | null;
}

export interface Mailbox {
  readonly email: string;
  readonly id: string;
}

export interface PageRequest {
  readonly after: FeedCursor | null;
  readonly email: string;
  readonly limit: number;
  readonly mailboxId: string;
  readonly organizationId: string;
  readonly since: Date;
  readonly userId: string;
}

export class GmailFeed extends Context.Tag("@avazal/ledger/GmailFeed")<
  GmailFeed,
  {
    readonly mailboxes: (
      orgId: string,
      userId: string
    ) => Effect.Effect<readonly Mailbox[]>;
    readonly page: (request: PageRequest) => Effect.Effect<FeedPage>;
    readonly arm?: (request: {
      readonly orgId: string;
      readonly userId: string;
      readonly mailboxId: string;
    }) => Effect.Effect<GmailBoundary | undefined>;
    readonly changed: Stream.Stream<void>;
  }
>() {}

export const GmailFeedNone = Layer.succeed(
  GmailFeed,
  GmailFeed.of({
    mailboxes: () => Effect.succeed([]),
    page: ({ after }) => Effect.succeed({ messages: [], next: after }),
    changed: Stream.never,
  })
);
