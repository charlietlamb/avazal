import { verbOf } from "@avazal/ambient/domain/assistant/tracking";
import type { RunReaction } from "@avazal/ambient/domain/jobs";
import type { Tracking } from "@avazal/ambient/services/assistant/tracking";
import { TrackingVerbs } from "@avazal/ambient/services/assistant/tracking-live";
import { Membership } from "@avazal/auth/membership/membership";
import { ChatPreferencesStore } from "@avazal/chat/repositories/chat-preferences";
import type { Database } from "@avazal/db/client";
import type { AgentUnavailable } from "@avazal/schema/ambient/triggers/errors";
import type { ReactionVerb } from "@avazal/schema/assistant/reactions";
import type { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import type { Member } from "@avazal/schema/principal";
import { Context, Effect, Layer, Match, Option } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";
import { asViewer, claimAsk, startAsk } from "./claim-ask";

export class ReactionRuns extends Context.Tag("@avazal/server/ReactionRuns")<
  ReactionRuns,
  { readonly run: (job: RunReaction) => Effect.Effect<void> }
>() {}

export const ReactionRunsLive = Layer.effect(
  ReactionRuns,
  Effect.gen(function* () {
    const membership = yield* Membership;
    const preferences = yield* ChatPreferencesStore;
    const verbs = yield* TrackingVerbs;
    const features = yield* WorkspaceFeatures;
    const context = yield* Effect.context<Database | Tracking>();

    const perform = (
      actor: Member,
      verb: ReactionVerb,
      { ref, added }: RunReaction
    ): Effect.Effect<
      unknown,
      TrackingNotFound | AgentUnavailable,
      Database | Tracking
    > => {
      const message = {
        conversationId: toConversationId(ref.conversationId),
        messageId: toExternalId(ref.id),
      };
      const as = (act: typeof verbs.release) =>
        asViewer(actor, message, (found) => act(actor, found));
      return Match.value(verb).pipe(
        Match.when("claim", () =>
          added ? claimAsk(actor, message, { signal: true }) : as(verbs.release)
        ),
        Match.when("run", () =>
          added ? startAsk(actor, message, Option.none()) : Effect.void
        ),
        Match.when("watch", () => (added ? as(verbs.watch) : Effect.void)),
        Match.when("done", () => (added ? as(verbs.done) : Effect.void)),
        Match.exhaustive
      );
    };

    const run = (job: RunReaction) =>
      Effect.gen(function* () {
        if (
          !(yield* features.enabled(
            job.organizationId,
            "assistant",
            job.userId
          ))
        ) {
          return yield* Effect.logInfo("reaction skipped: assistant is off");
        }
        const actor = yield* membership.lookup(job.userId, job.organizationId);
        if (Option.isNone(actor)) {
          return yield* Effect.logInfo("reaction by a non-member skipped");
        }
        const { reactionTriggers } = yield* preferences.get(actor.value);
        const verb = verbOf(reactionTriggers, job.emoji);
        if (Option.isNone(verb)) {
          return yield* Effect.logInfo("reaction is not a verb any more");
        }
        yield* perform(actor.value, verb.value, job).pipe(
          Effect.catchAll((error) =>
            Effect.zipRight(
              Effect.logInfo("reaction verb refused").pipe(
                Effect.annotateLogs({ error: error._tag })
              ),
              verbs.refused(actor.value, job.ref, error.message)
            )
          ),
          Effect.annotateLogs({ verb: verb.value })
        );
      }).pipe(
        Effect.provide(context),
        Effect.annotateLogs({ emoji: job.emoji, added: job.added }),
        Effect.withSpan("ReactionRuns.run")
      );

    return ReactionRuns.of({ run });
  })
);
