import { Schema } from "effect";
import { ExternalId } from "./chat-ids";

export const FOLLOWED_THREADS_MAX = 5000;

export const FollowedThreadRef = Schema.Struct({
  conversationId: ExternalId,
  rootId: ExternalId,
  lastReadId: Schema.NullOr(ExternalId),
});
export type FollowedThreadRef = typeof FollowedThreadRef.Type;

export const FollowedThreadsSnapshot = Schema.Struct({
  memberId: ExternalId,
  threads: Schema.Array(FollowedThreadRef).pipe(
    Schema.maxItems(FOLLOWED_THREADS_MAX)
  ),
});
export type FollowedThreadsSnapshot = typeof FollowedThreadsSnapshot.Type;

export const FollowedThreadsImported = Schema.Struct({
  following: Schema.NonNegativeInt,
  unfollowed: Schema.NonNegativeInt,
  fetching: Schema.NonNegativeInt,
  skipped: Schema.NonNegativeInt,
});
export type FollowedThreadsImported = typeof FollowedThreadsImported.Type;
