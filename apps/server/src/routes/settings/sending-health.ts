import { Compose } from "@avazal/ai/compose";
import { ReplySender } from "@avazal/ai/send-reply";
import { Postmaster } from "@avazal/deliverability/postmaster";
import {
  draftOfEmail,
  SendVerdicts,
} from "@avazal/deliverability/send-verdicts";
import { SendingHealth } from "@avazal/deliverability/sending-health";
import { MailAccountId } from "@avazal/mail/account";
import { MailAccounts } from "@avazal/mail/mail-accounts";
import { CurrentMember, type Session } from "@avazal/schema/principal";
import type {
  PermissionRequest,
  VerdictRequest,
  WarmUpRequest,
} from "@avazal/schema/sending-health";
import { HttpApiError } from "@effect/platform";
import { Clock, Effect, Option, Schema } from "effect";
import { requirePermission } from "../../http/permit";
import {
  composePreviewFailure,
  postmasterFailure,
  replyPreviewFailure,
  sendingHealthFailure,
} from "../mail/sending-health-errors";

export const sendingHealthOverview = ({
  urlParams,
}: {
  readonly urlParams: { readonly timeZone?: string };
}) =>
  Effect.gen(function* () {
    return yield* (yield* SendingHealth).overview(
      yield* CurrentMember,
      urlParams.timeZone
    );
  }).pipe(Effect.withSpan("SendingHealthApi.overview"));

export const checkSendingDomain = ({
  path,
  urlParams,
}: {
  readonly path: { readonly domain: string };
  readonly urlParams: { readonly timeZone?: string };
}) =>
  Effect.gen(function* () {
    return yield* (yield* SendingHealth).domain(
      yield* CurrentMember,
      path.domain,
      urlParams.timeZone
    );
  }).pipe(
    Effect.catchAll(sendingHealthFailure),
    Effect.withSpan("SendingHealthApi.check"),
    Effect.annotateLogs({ domain: path.domain })
  );

export const setWarmUp = ({
  path,
  payload,
  urlParams,
}: {
  readonly path: { readonly domain: string };
  readonly payload: WarmUpRequest;
  readonly urlParams: { readonly timeZone?: string };
}) =>
  Effect.gen(function* () {
    const member = yield* requirePermission({ sendingDomain: ["manage"] });
    return yield* (yield* SendingHealth)
      .setWarmUp(member, path.domain, payload.enabled, urlParams.timeZone)
      .pipe(Effect.catchAll(sendingHealthFailure));
  }).pipe(
    Effect.withSpan("SendingHealthApi.warmUp"),
    Effect.annotateLogs({ domain: path.domain })
  );

export const setUpPostmaster = ({
  path,
  urlParams,
}: {
  readonly path: { readonly domain: string };
  readonly urlParams: { readonly timeZone?: string };
}) =>
  Effect.gen(function* () {
    const member = yield* requirePermission({ sendingDomain: ["manage"] });
    return yield* (yield* Postmaster)
      .setup(member, path.domain, urlParams.timeZone)
      .pipe(Effect.catchAll(postmasterFailure));
  }).pipe(
    Effect.withSpan("SendingHealthApi.postmaster"),
    Effect.annotateLogs({ domain: path.domain })
  );

const accountIdOf = Schema.decodeUnknownOption(MailAccountId);

export const requestPermission = ({
  payload,
}: {
  readonly payload: PermissionRequest;
}) =>
  Effect.gen(function* () {
    const accountId =
      payload.accountId === undefined
        ? undefined
        : Option.getOrUndefined(accountIdOf(payload.accountId));
    if (payload.accountId !== undefined && accountId === undefined) {
      return yield* new HttpApiError.NotFound();
    }
    const requested = yield* (yield* MailAccounts).requestPermission(
      yield* CurrentMember,
      accountId,
      new Date(yield* Clock.currentTimeMillis)
    );
    if (!requested) {
      return yield* new HttpApiError.NotFound();
    }
  }).pipe(
    Effect.withSpan("SendingHealthApi.requestPermission"),
    Effect.annotateLogs({
      accountId: payload.accountId,
      capability: payload.capability,
    })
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
    const session = yield* CurrentMember;
    const preview = yield* draftFor(session, payload);
    return yield* (yield* SendVerdicts).review(
      session,
      preview.accountId,
      {
        ...draftOfEmail(preview.email),
        takenSlots: "takenSlots" in preview ? preview.takenSlots : [],
      },
      payload._tag === "compose" ? payload.timeZone : payload.reply.timeZone
    );
  }).pipe(
    Effect.withSpan("SendingHealthApi.verdict"),
    Effect.annotateLogs({ source: payload._tag })
  );
