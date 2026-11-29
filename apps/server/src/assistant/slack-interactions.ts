import { Membership } from "@avazal/auth/membership/membership";
import type { InvalidSignature } from "@avazal/chat/domain/errors";
import type { IngestRequest } from "@avazal/chat/ports/chat-provider-types";
import {
  type SlackActor,
  SlackActors,
} from "@avazal/chat/repositories/accounts/slack-actors";
import { ChatIngest } from "@avazal/chat-sync/services/ingest/ingest";
import { OrganizationId, UserId } from "@avazal/schema/principal";
import {
  type Interaction,
  InteractionPayload,
  type InteractionReply,
} from "@avazal/schema/slack/interactions";
import { SLACK_PROVIDER_ID } from "@avazal/slack/transport/wire";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { WorkspaceFeatures } from "../workspace-features/workspace-features";
import { AssistantIntents, type InteractionResult } from "./assistant-intents";

export class SlackInteractions extends Context.Tag(
  "@avazal/server/SlackInteractions"
)<
  SlackInteractions,
  {
    readonly receive: (
      request: IngestRequest,
      options: { readonly trusted: boolean }
    ) => Effect.Effect<InteractionResult, InvalidSignature>;
  }
>() {}

const decodePayload = Schema.decodeUnknownOption(InteractionPayload);

const payloadOf = (request: IngestRequest) =>
  Option.flatMap(
    Option.fromNullable(new URLSearchParams(request.rawBody).get("payload")),
    decodePayload
  );

export const socketRequest = (payload: unknown): IngestRequest => ({
  headers: {},
  rawBody: new URLSearchParams({ payload: JSON.stringify(payload) }).toString(),
});

const ignored = (reason: string) =>
  Effect.as(
    Effect.logInfo("slack interaction ignored").pipe(
      Effect.annotateLogs({ reason })
    ),
    Option.none<InteractionReply>()
  );

export const SlackInteractionsLive = Layer.effect(
  SlackInteractions,
  Effect.gen(function* () {
    const ingest = yield* ChatIngest;
    const actors = yield* SlackActors;
    const membership = yield* Membership;
    const features = yield* WorkspaceFeatures;
    const intents = yield* AssistantIntents;

    const memberOf = (actor: SlackActor) =>
      membership.lookup(
        UserId.make(actor.userId),
        OrganizationId.make(actor.organizationId)
      );

    const dispatch = (interaction: Interaction) =>
      Effect.gen(function* () {
        const found = yield* actors.resolve(
          interaction.team.id,
          interaction.user.id
        );
        const [actor] = found;
        if (actor === undefined || found.length > 1) {
          return yield* ignored(
            actor === undefined ? "not a member" : "ambiguous member"
          );
        }
        const member = yield* memberOf(actor);
        if (Option.isNone(member)) {
          return yield* ignored("not a member");
        }
        if (
          !(yield* features.enabled(member.value.organizationId, "assistant"))
        ) {
          return yield* ignored("assistant off");
        }
        return yield* intents.handle(interaction, {
          member: member.value,
          workspaceId: actor.workspaceId,
        });
      });

    return SlackInteractions.of({
      receive: (request, { trusted }) =>
        Effect.gen(function* () {
          if (!trusted) {
            yield* ingest.verify(SLACK_PROVIDER_ID, request).pipe(
              Effect.catchTags({
                Transient: Effect.die,
                RateLimited: Effect.die,
                ProviderUnavailable: Effect.die,
              })
            );
          }
          return yield* Option.match(payloadOf(request), {
            onNone: () => ignored("undecodable payload"),
            onSome: dispatch,
          });
        }).pipe(
          Effect.tapErrorTag("InvalidSignature", () =>
            Effect.logWarning("slack interaction signature rejected")
          ),
          Effect.withSpan("SlackInteractions.receive")
        ),
    });
  })
);
