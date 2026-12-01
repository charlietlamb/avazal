import type { Origin } from "@avazal/ambient/repositories/receipt-store";
import type { Member } from "@avazal/schema/principal";
import { HttpServerRequest } from "@effect/platform";
import { Effect } from "effect";

const IDEMPOTENCY_HEADER = "idempotency-key";

export const originOf = (
  member: Member
): Effect.Effect<Origin, never, HttpServerRequest.HttpServerRequest> =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const key =
      request.headers[IDEMPOTENCY_HEADER] ??
      (yield* Effect.sync(() => crypto.randomUUID()));
    const run = member.agent?.run;
    return {
      stepKey: `${member.userId}:${key}`,
      ...(run === undefined ? {} : { runId: run.runId }),
    };
  });
