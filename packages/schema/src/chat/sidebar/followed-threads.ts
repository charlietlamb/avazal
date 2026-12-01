import { Schema } from "effect";
import {
  ExternalId,
  SlackMemberId,
  SlackMessageId,
  SlackThreadRootId,
} from "../ids";

export const FOLLOWED_THREADS_MAX = 5000;

export const ThreadRead = Schema.Struct({
  messageId: SlackMessageId,
  at: Schema.Date,
});
export type ThreadRead = typeof ThreadRead.Type;

export const FollowedThreadRef = Schema.Struct({
  conversationId: ExternalId,
  rootId: SlackThreadRootId,
  lastRead: Schema.NullOr(ThreadRead),
});
export type FollowedThreadRef = typeof FollowedThreadRef.Type;

export const FollowedThreadKey = FollowedThreadRef.pick(
  "conversationId",
  "rootId"
);
export type FollowedThreadKey = typeof FollowedThreadKey.Type;

export const FollowedThreadsSnapshot = Schema.Struct({
  memberId: SlackMemberId,
  threads: Schema.Array(FollowedThreadRef).pipe(
    Schema.maxItems(FOLLOWED_THREADS_MAX)
  ),
});
export type FollowedThreadsSnapshot = typeof FollowedThreadsSnapshot.Type;

export const FollowedThreadsImported = Schema.Struct({
  following: Schema.NonNegativeInt,
  unfollowed: Schema.NonNegativeInt,
  behind: Schema.Array(FollowedThreadKey),
  skipped: Schema.NonNegativeInt,
});
export type FollowedThreadsImported = typeof FollowedThreadsImported.Type;
