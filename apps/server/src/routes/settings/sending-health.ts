import { Compose } from "@avazal/ai/compose";
import { ReplySender } from "@avazal/ai/send-reply";
import {
  draftOfEmail,
  SendVerdicts,
} from "@avazal/deliverability/send-verdicts";
import { SendingHealth } from "@avazal/deliverability/sending-health";
import { CurrentSession, type Session } from "@avazal/schema/mail";
import type { VerdictRequest } from "@avazal/schema/sending-health";
import { Effect } from "effect";
import {
  composePreviewFailure,
  replyPreviewFailure,
  sendingHealthFailure,
} from "../mail/sending-health-errors";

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

const draftFor = (session: Session, request: VerdictRequest) =>
  request._tag === "compose"
    ? Effect.flatMap(Compose, (compose) =>
        compose
          .preview(session, request.composeId)
          .pipe(Effect.catchAll(composePreviewFailure))
      )
    : Effect.flatMap(ReplySender, (sender) =>
        sender
          .preview(session, request.threadId, request.reply)
          .pipe(Effect.catchAll(replyPreviewFailure))
      );

export const sendVerdict = ({
  payload,
}: {
  readonly payload: VerdictRequest;
}) =>
  Effect.gen(function* () {
    const session = yield* CurrentSession;
    const { accountId, email } = yield* draftFor(session, payload);
    return yield* (yield* SendVerdicts).review(
      session,
      accountId,
      draftOfEmail(email)
    );
  }).pipe(
    Effect.withSpan("SendingHealthApi.verdict"),
    Effect.annotateLogs({ source: payload._tag })
  );
