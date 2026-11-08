import { ReplySender } from "@avazal/ai/services/compose/send-reply";
import { DraftTrigger } from "@avazal/ai/services/drafts/draft-trigger";
import { Drafts } from "@avazal/ai/services/drafts/drafts";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder } from "@effect/platform";
import { Effect } from "effect";
import { dependencyUnreachable, notFound } from "../../http/api-errors";
import { replyFailure } from "./errors";

export const DraftsApiLive = HttpApiBuilder.group(
  AvazalApi,
  "drafts",
  (handlers) =>
    Effect.gen(function* () {
      const trigger = yield* DraftTrigger;
      const drafts = yield* Drafts;
      const sender = yield* ReplySender;

      return handlers
        .handle("request", ({ path }) =>
          Effect.gen(function* () {
            const requested = yield* trigger
              .request(yield* CurrentMember, path.threadId)
              .pipe(Effect.catchTag("Transient", dependencyUnreachable));
            if (!requested) {
              return yield* notFound();
            }
          }).pipe(
            Effect.withSpan("DraftsApi.request"),
            Effect.annotateLogs({ threadId: path.threadId })
          )
        )
        .handle("edit", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            drafts.edit(member, path.draftId, payload)
          ).pipe(
            Effect.catchTag("DraftNotFound", notFound),
            Effect.withSpan("DraftsApi.edit"),
            Effect.annotateLogs({ draftId: path.draftId })
          )
        )
        .handle("discard", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            drafts.discard(member, path.draftId)
          ).pipe(
            Effect.catchTag("DraftNotFound", notFound),
            Effect.withSpan("DraftsApi.discard"),
            Effect.annotateLogs({ draftId: path.draftId })
          )
        )
        .handle("keep", ({ path }) =>
          Effect.flatMap(CurrentMember, (member) =>
            drafts.keep(member, path.draftId)
          ).pipe(
            Effect.catchTag("DraftNotFound", notFound),
            Effect.withSpan("DraftsApi.keep"),
            Effect.annotateLogs({ draftId: path.draftId })
          )
        )
        .handle("reply", ({ path, payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            sender.reply(member, path.threadId, payload)
          ).pipe(
            Effect.catchAll(replyFailure),
            Effect.withSpan("DraftsApi.reply"),
            Effect.annotateLogs({ threadId: path.threadId })
          )
        )
        .handle("settings", () =>
          Effect.flatMap(CurrentMember, drafts.settings).pipe(
            Effect.withSpan("DraftsApi.settings")
          )
        )
        .handle("updateSettings", ({ payload }) =>
          Effect.flatMap(CurrentMember, (member) =>
            drafts.updateSettings(member, payload)
          ).pipe(Effect.withSpan("DraftsApi.updateSettings"))
        );
    })
);
