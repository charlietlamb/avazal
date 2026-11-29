import { Asks } from "@avazal/agents/services/asks";
import { NotApprover } from "@avazal/schema/agents/runs/decisions-api";
import { CurrentMember } from "@avazal/schema/principal";
import { PublicApi } from "@avazal/schema/public/public-api";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";

const personOnly = CurrentMember.pipe(
  Effect.filterOrFail(
    (member) => member.agent === undefined,
    () =>
      new NotApprover({
        message: "Only the person who started this run can answer its asks.",
      })
  )
);

export const PublicAsksLive = HttpApiBuilder.group(
  PublicApi,
  "asks",
  (handlers) =>
    Effect.map(Asks, (asks) =>
      handlers.handle("decide", ({ payload: { askId, ...answer } }) =>
        personOnly.pipe(
          Effect.flatMap((member) => asks.decide(member, askId, answer)),
          Effect.as({}),
          Effect.withSpan("PublicAsks.decide"),
          Effect.annotateLogs({ askId })
        )
      )
    )
);
