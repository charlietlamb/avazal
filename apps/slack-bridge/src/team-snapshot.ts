import type { SlackConnectionRef } from "@avazal/schema/chat-connection-ref";
import { FollowedThreadsSnapshot } from "@avazal/schema/chat-followed-threads";
import { ACCOUNT_MISMATCH } from "@avazal/schema/chat-snapshot-outcome";
import { AuthTest } from "@avazal/slack/auth-test";
import { followedThreadRefs } from "@avazal/slack/followed-threads";
import { sameSlackAccount } from "@avazal/slack/session-identity";
import { ThreadSubscriptionsPage } from "@avazal/slack/thread-subscriptions";
import { Data, Effect, Schema } from "effect";
import type { PageRead } from "./page-read";

export class TeamSkipped extends Data.TaggedError("TeamSkipped")<{
  readonly reason: string;
}> {}

const decodeAs =
  <A, I>(schema: Schema.Schema<A, I>, reason: string) =>
  (input: unknown) =>
    Schema.decodeUnknown(schema)(input).pipe(
      Effect.mapError(() => new TeamSkipped({ reason }))
    );

const decodeAuth = decodeAs(AuthTest, "invalid_auth");
const decodePages = decodeAs(
  Schema.Array(ThreadSubscriptionsPage),
  "invalid_threads"
);
const decodeSnapshot = decodeAs(FollowedThreadsSnapshot, "invalid_snapshot");

export const teamSnapshot = (read: PageRead, connection: SlackConnectionRef) =>
  Effect.gen(function* () {
    if (!read.ok) {
      return yield* new TeamSkipped({ reason: read.error });
    }
    if (!read.complete) {
      return yield* new TeamSkipped({ reason: "too_many_threads" });
    }
    const auth = yield* decodeAuth(read.auth);
    if (!sameSlackAccount(auth, connection)) {
      return yield* new TeamSkipped({ reason: ACCOUNT_MISMATCH });
    }
    const pages = yield* decodePages(read.pages);
    return yield* decodeSnapshot({
      memberId: connection.memberId,
      threads: followedThreadRefs(pages.flatMap((page) => page.subscriptions)),
    });
  });
