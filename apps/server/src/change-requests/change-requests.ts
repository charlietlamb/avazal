import { findUser } from "@avazal/auth/membership/member-queries";
import { Billing } from "@avazal/billing/ports/billing";
import { Database } from "@avazal/db/client";
import {
  ChangeRequestId,
  type ChangeRequestStarted,
} from "@avazal/schema/change-requests";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { Context, Data, Effect, Layer } from "effect";
import {
  type RoutineBusy,
  RoutineClient,
  type RoutineUnavailable,
} from "./routine-client";
import { routinePayload } from "./routine-payload";

class ChangeRequestsNotAllowed extends Data.TaggedError(
  "ChangeRequestsNotAllowed"
) {}

export interface ChangeRequestsShape {
  readonly available: (member: Member) => Effect.Effect<boolean>;
  readonly start: (
    member: Member,
    prompt: string
  ) => Effect.Effect<
    ChangeRequestStarted,
    ChangeRequestsNotAllowed | RoutineBusy | RoutineUnavailable
  >;
}

export class ChangeRequests extends Context.Tag(
  "@avazal/server/ChangeRequests"
)<ChangeRequests, ChangeRequestsShape>() {}

export const ChangeRequestsLive = Layer.effect(
  ChangeRequests,
  Effect.gen(function* () {
    const routine = yield* RoutineClient;
    const billing = yield* Billing;
    const db = yield* Database;

    const allows = (member: Member) =>
      routine.configured
        ? billing.entitled({ id: member.organizationId }, "change_requests")
        : Effect.succeed(false);

    const requesterOf = (member: Member) =>
      Effect.promise(() => findUser(db, member.userId)).pipe(
        Effect.map((found) =>
          found
            ? { name: found.name, email: found.email }
            : { name: "", email: member.userId }
        )
      );

    const available = (member: Member) =>
      allows(member).pipe(Effect.withSpan("ChangeRequests.available"));

    const start = (member: Member, prompt: string) =>
      Effect.gen(function* () {
        if (!(yield* allows(member))) {
          return yield* new ChangeRequestsNotAllowed();
        }
        const id = yield* makeBrandedId(ChangeRequestId, "creq");
        const requester = yield* requesterOf(member);
        const session = yield* routine.fire(
          routinePayload({ id, requester, prompt })
        );
        yield* Effect.logInfo("change request started").pipe(
          Effect.annotateLogs({ changeRequestId: id })
        );
        return { id, sessionUrl: session.sessionUrl };
      }).pipe(
        Effect.annotateLogs({
          organizationId: member.organizationId,
          userId: member.userId,
        }),
        Effect.withSpan("ChangeRequests.start")
      );

    return ChangeRequests.of({ available, start });
  })
);
