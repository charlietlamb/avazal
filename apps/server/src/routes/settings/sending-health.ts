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
import { AvazalApi } from "@avazal/schema/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Clock, Effect, Option, Schema } from "effect";
import { requirePermission } from "../../http/permit";
import {
  composePreviewFailure,
  postmasterFailure,
  replyPreviewFailure,
  sendingDomainMissing,
} from "../mail/errors";

const accountIdOf = Schema.decodeUnknownOption(MailAccountId);

const manageSendingDomain = requirePermission({ sendingDomain: ["manage"] });

export const SendingHealthApiLive = HttpApiBuilder.group(
  AvazalApi,
  "sendingHealth",
  (handlers) =>
    Effect.gen(function* () {
      const health = yield* SendingHealth;
      const postmaster = yield* Postmaster;
      const accounts = yield* MailAccounts;
      const verdicts = yield* SendVerdicts;
      const compose = yield* Compose;
      const replies = yield* ReplySender;

      return handlers
        .handle("overview", ({ urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            health.overview(member, urlParams.timeZone)
          ).pipe(Effect.withSpan("SendingHealthApi.overview"))
        )
        .handle("check", ({ path, urlParams }) =>
          Effect.flatMap(CurrentMember, (member) =>
            health.domain(member, path.domain, urlParams.timeZone)
          ).pipe(
            Effect.catchTag("SendingDomainNotFound", sendingDomainMissing),
            Effect.withSpan("SendingHealthApi.check"),
            Effect.annotateLogs({ domain: path.domain })
          )
        )
        .handle("warmUp", ({ path, payload, urlParams }) =>
          Effect.flatMap(manageSendingDomain, (member) =>
            health
              .setWarmUp(
                member,
                path.domain,
                payload.enabled,
                urlParams.timeZone
              )
              .pipe(
                Effect.catchTag("SendingDomainNotFound", sendingDomainMissing)
              )
          ).pipe(
            Effect.withSpan("SendingHealthApi.warmUp"),
            Effect.annotateLogs({ domain: path.domain })
          )
        )
        .handle("postmaster", ({ path, urlParams }) =>
          Effect.flatMap(manageSendingDomain, (member) =>
            postmaster
              .setup(member, path.domain, urlParams.timeZone)
              .pipe(Effect.catchAll(postmasterFailure))
          ).pipe(
            Effect.withSpan("SendingHealthApi.postmaster"),
            Effect.annotateLogs({ domain: path.domain })
          )
        )
        .handle("requestPermission", ({ payload }) =>
          Effect.gen(function* () {
            const accountId =
              payload.accountId === undefined
                ? Option.some(undefined)
                : accountIdOf(payload.accountId);
            if (Option.isNone(accountId)) {
              return yield* new HttpApiError.NotFound();
            }
            const requested = yield* accounts.requestPermission(
              yield* CurrentMember,
              accountId.value,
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
          )
        )
        .handle("verdict", ({ payload }) =>
          Effect.gen(function* () {
            const member = yield* CurrentMember;
            const preview = yield* payload._tag === "compose"
              ? compose
                  .preview(member, payload.composeId)
                  .pipe(Effect.catchAll(composePreviewFailure))
              : replies
                  .preview(member, payload.threadId, payload.reply)
                  .pipe(Effect.catchAll(replyPreviewFailure));
            return yield* verdicts.review(
              member,
              preview.accountId,
              {
                ...draftOfEmail(preview.email),
                takenSlots: "takenSlots" in preview ? preview.takenSlots : [],
              },
              payload._tag === "compose"
                ? payload.timeZone
                : payload.reply.timeZone
            );
          }).pipe(
            Effect.withSpan("SendingHealthApi.verdict"),
            Effect.annotateLogs({ source: payload._tag })
          )
        );
    })
);
