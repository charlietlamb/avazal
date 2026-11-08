import { DraftVerdicts } from "@avazal/ai/services/drafts/draft-verdicts";
import { MailSettings } from "@avazal/ai/services/mail-settings";
import { Postmaster } from "@avazal/deliverability/services/postmaster/postmaster";
import { SendingHealth } from "@avazal/deliverability/services/sending/sending-health";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpApiError } from "@effect/platform";
import { Effect } from "effect";
import { requirePermission } from "../../http/permit";
import {
  draftPreviewFailure,
  postmasterFailure,
  sendingDomainMissing,
} from "../mail/errors";

const manageSendingDomain = requirePermission({ sendingDomain: ["manage"] });

export const SendingHealthApiLive = HttpApiBuilder.group(
  AvazalApi,
  "sendingHealth",
  (handlers) =>
    Effect.gen(function* () {
      const health = yield* SendingHealth;
      const postmaster = yield* Postmaster;
      const settings = yield* MailSettings;
      const verdicts = yield* DraftVerdicts;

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
            const requested = yield* settings.requestPermission(
              yield* CurrentMember,
              payload.accountId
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
          Effect.flatMap(CurrentMember, (member) =>
            verdicts
              .verdictFor(member, payload)
              .pipe(Effect.catchAll(draftPreviewFailure))
          ).pipe(
            Effect.withSpan("SendingHealthApi.verdict"),
            Effect.annotateLogs({ source: payload._tag })
          )
        );
    })
);
