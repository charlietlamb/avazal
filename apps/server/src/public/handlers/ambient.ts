import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { CurrentMember, type Member } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder, HttpServerRequest } from "@effect/platform";
import { Effect } from "effect";
import {
  type AmbientTool,
  linksAdd,
  noticesSend,
  remindersSet,
  tasksCreate,
} from "../../ambient/ambient-tools";

const IDEMPOTENCY_HEADER = "idempotency-key";

const originOf = (member: Member) =>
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

const applied =
  <I, E>(tool: AmbientTool<I, E>) =>
  ({ payload }: { readonly payload: I }) =>
    Effect.gen(function* () {
      const member = yield* CurrentMember;
      const apply = tool.apply(yield* AmbientEffects);
      return yield* apply(member, payload, yield* originOf(member));
    }).pipe(Effect.withSpan(`PublicAmbient.${tool.name}`));

export const PublicAmbientLive = HttpApiBuilder.group(
  PublicApi,
  "ambient",
  (handlers) =>
    handlers
      .handle("create", applied(tasksCreate))
      .handle("set", applied(remindersSet))
      .handle("send", applied(noticesSend))
      .handle("add", applied(linksAdd))
);
