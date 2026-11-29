import { Membership } from "@avazal/auth/membership/membership";
import { Database } from "@avazal/db/client";
import type {
  AccessRequest,
  AccessRequestInput,
  PendingIdentity,
} from "@avazal/schema/access/requests";
import { Clock, Context, Effect, Layer, Option } from "effect";
import { AccessApprovals } from "./access-approvals";
import { normalizeEmail } from "./access-email";
import {
  type AccessRequestRow,
  claimRequest,
  latestRequest,
  referrerOf,
  toAccessRequest,
  upsertRequest,
} from "./access-request-rows";
import { isCreditable } from "./referral";

const REQUEST_ID_PREFIX = "areq_";

export interface AccessRequestsShape {
  readonly mine: (
    requester: PendingIdentity
  ) => Effect.Effect<AccessRequest | null>;
  readonly submit: (
    requester: PendingIdentity,
    input: AccessRequestInput
  ) => Effect.Effect<AccessRequest>;
}

export class AccessRequests extends Context.Tag(
  "@avazal/server/AccessRequests"
)<AccessRequests, AccessRequestsShape>() {}

export const AccessRequestsLive = Layer.effect(
  AccessRequests,
  Effect.gen(function* () {
    const db = yield* Database;
    const membership = yield* Membership;
    const approvals = yield* AccessApprovals;

    const organizationOf = (requester: PendingIdentity) =>
      Effect.map(membership.resolve(requester.userId, Option.none()), (found) =>
        Option.match(found, {
          onNone: () => null,
          onSome: (member) => member.organizationId,
        })
      );

    const submit = Effect.fn("AccessRequests.submit")(
      function* (requester: PendingIdentity, input: AccessRequestInput) {
        const organizationId = yield* organizationOf(requester);
        const referrerId = input.referrerUserId;
        const referrer =
          referrerId === undefined
            ? undefined
            : yield* Effect.promise(() => referrerOf(db, referrerId));
        const credited =
          referrer !== undefined &&
          isCreditable(requester, input.email, referrer)
            ? referrer.id
            : null;
        const createdAt = new Date(yield* Clock.currentTimeMillis);
        const row = yield* Effect.promise(() =>
          upsertRequest(db, {
            id: `${REQUEST_ID_PREFIX}${crypto.randomUUID()}`,
            organizationId,
            userId: requester.userId,
            email: normalizeEmail(input.email),
            referrerUserId: credited,
            sourceObjectId: input.sourceObjectId ?? null,
            createdAt,
          })
        );
        if (row === undefined) {
          return yield* Effect.dieMessage("access request was not stored");
        }
        return yield* toAccessRequest(row);
      },
      (effect, requester) =>
        Effect.annotateLogs(effect, { userId: requester.userId })
    );

    const claim = (requester: PendingIdentity, row: AccessRequestRow) =>
      Effect.gen(function* () {
        const organizationId = yield* organizationOf(requester);
        if (organizationId === null) {
          return;
        }
        yield* approvals.grantRequested(organizationId);
        yield* Effect.promise(() => claimRequest(db, row.id, organizationId));
      }).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning("approved request not claimed").pipe(
            Effect.annotateLogs({ error: error._tag })
          )
        )
      );

    const mine = Effect.fn("AccessRequests.mine")(
      function* (requester: PendingIdentity) {
        const row = yield* Effect.promise(() =>
          latestRequest(db, requester.userId)
        );
        if (row === undefined) {
          return null;
        }
        if (row.status === "approved" && row.organizationId === null) {
          yield* claim(requester, row);
        }
        return yield* toAccessRequest(row);
      },
      (effect, requester) =>
        Effect.annotateLogs(effect, { userId: requester.userId })
    );

    return AccessRequests.of({ mine, submit });
  })
);
