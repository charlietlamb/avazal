import {
  type HarnessError,
  harnessError,
} from "@avazal/agents/harness/harness-error";
import { hopliteThreadRoute } from "@avazal/agents/harness/hoplite/hoplite-thread-route";
import { findUser } from "@avazal/auth/membership/member-queries";
import { Billing } from "@avazal/billing/ports/billing";
import { Database } from "@avazal/db/client";
import {
  ChangeRequestId,
  type ChangeRequestStarted,
} from "@avazal/schema/change-requests";
import { makeBrandedId } from "@avazal/schema/ids/make-id";
import type { Member } from "@avazal/schema/principal";
import { Context, Data, Effect, Layer, Option } from "effect";
import { changeRequestPrompt } from "./change-request-prompt";
import { ChangeRequestsConfig } from "./change-requests-config";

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
    ChangeRequestsNotAllowed | HarnessError
  >;
}

export class ChangeRequests extends Context.Tag(
  "@avazal/server/ChangeRequests"
)<ChangeRequests, ChangeRequestsShape>() {}

export const ChangeRequestsLive = Layer.effect(
  ChangeRequests,
  Effect.gen(function* () {
    const config = yield* ChangeRequestsConfig;
    const billing = yield* Billing;
    const db = yield* Database;
    const hoplite = yield* Effect.transposeMapOption(
      config.hoplite,
      hopliteThreadRoute
    );

    const allows = (member: Member) =>
      Option.isSome(hoplite)
        ? billing.entitled(
            { id: member.organizationId, entityId: member.userId },
            "change_requests"
          )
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
        const client = yield* Effect.orElseFail(hoplite, () =>
          harnessError("unavailable", "change requests are not configured")
        );
        const id = yield* makeBrandedId(ChangeRequestId, "creq");
        const requester = yield* requesterOf(member);
        const thread = yield* client.start({
          requestId: id,
          prompt: changeRequestPrompt({ id, requester, prompt }),
          title: prompt,
        });
        yield* Effect.logInfo("change request started").pipe(
          Effect.annotateLogs({ changeRequestId: id })
        );
        return { id, sessionUrl: thread.url };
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
