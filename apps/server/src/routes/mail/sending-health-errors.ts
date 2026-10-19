import type { SendingDomainNotFound } from "@avazal/deliverability/errors";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";

export const sendingHealthFailure = Match.type<SendingDomainNotFound>().pipe(
  Match.tagsExhaustive({
    SendingDomainNotFound: () => Effect.fail(new HttpApiError.NotFound()),
  })
);
