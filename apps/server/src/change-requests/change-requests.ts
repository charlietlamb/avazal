import { Database } from "@avazal/db/client";
import { user } from "@avazal/db/schema";
import { makeBrandedId } from "@avazal/ids";
import {
  ChangeRequestId,
  type ChangeRequestStarted,
} from "@avazal/schema/change-requests";
import type { Member } from "@avazal/schema/principal";
import { eq } from "drizzle-orm";
import { Context, Data, Effect, Layer, Option } from "effect";
import { ChangeRequestsConfig } from "./change-requests-config";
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
    const config = yield* ChangeRequestsConfig;
    const routine = yield* RoutineClient;
    const db = yield* Database;

    const allows = (member: Member) =>
      Option.isSome(config.routine) &&
      config.organizationIds.has(member.organizationId);

    const requesterOf = (member: Member) =>
      Effect.promise(() =>
        db
          .select({ name: user.name, email: user.email })
          .from(user)
          .where(eq(user.id, member.userId))
      ).pipe(
        Effect.map(([found]) => found ?? { name: "", email: member.userId })
      );

    const available = (member: Member) =>
      Effect.succeed(allows(member)).pipe(
        Effect.withSpan("ChangeRequests.available")
      );

    const start = (member: Member, prompt: string) =>
      Effect.gen(function* () {
        if (!allows(member)) {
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
