import { SendingHealth } from "@avazal/deliverability/sending-health";
import { CurrentSession } from "@avazal/schema/mail";
import { Effect } from "effect";
import { sendingHealthFailure } from "../mail/sending-health-errors";

export const sendingHealthOverview = () =>
  Effect.gen(function* () {
    return yield* (yield* SendingHealth).overview(yield* CurrentSession);
  }).pipe(Effect.withSpan("SendingHealthApi.overview"));

export const checkSendingDomain = ({
  path,
}: {
  readonly path: { readonly domain: string };
}) =>
  Effect.gen(function* () {
    return yield* (yield* SendingHealth).domain(
      yield* CurrentSession,
      path.domain
    );
  }).pipe(
    Effect.catchAll(sendingHealthFailure),
    Effect.withSpan("SendingHealthApi.check"),
    Effect.annotateLogs({ domain: path.domain })
  );
