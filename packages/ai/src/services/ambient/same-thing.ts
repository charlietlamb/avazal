import { SameThing } from "@avazal/ambient/ports/same-thing";
import { Billing } from "@avazal/billing/ports/billing";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { Effect, Layer, Option } from "effect";
import { linkQuestions } from "../../domain/ambient/questions";
import { truncate } from "../../domain/facts/excerpt";
import { neutralizeChat } from "../../domain/prompts/neutralize";
import { ChatArrivals } from "../../repositories/ambient/chat-arrivals";
import { Jev } from "../jev/jev";

const EXCERPT_CHARS = 1500;

export const SameThingLive = Layer.effect(
  SameThing,
  Effect.gen(function* () {
    const arrivals = yield* ChatArrivals;
    const jev = yield* Jev;
    const billing = yield* Billing;

    const excerpt = (organizationId: string, ref: MessageRef) =>
      ref.source === "chat"
        ? arrivals
            .load({
              _tag: "ClassifyChat",
              organizationId,
              conversationId: toConversationId(ref.conversationId),
              messageId: toExternalId(ref.id),
            })
            .pipe(
              Effect.map(
                Option.map(({ text }) =>
                  truncate(neutralizeChat(text), EXCERPT_CHARS)
                )
              )
            )
        : Effect.succeedNone;

    return SameThing.of({
      check: (organizationId, message, candidate, kind) =>
        Effect.gen(function* () {
          const [text, earlier] = yield* Effect.all([
            Effect.flatten(excerpt(organizationId, message)),
            Effect.flatten(excerpt(organizationId, candidate)),
          ]);
          const decision = yield* jev.decide(
            { message: text, earlier },
            { link: linkQuestions[kind] }
          );
          yield* billing.track({ id: organizationId }, "classifications");
          return Option.some(decision.answers.link);
        }).pipe(
          Effect.catchAllCause(() => Effect.succeedNone),
          Effect.withSpan("SameThing.check"),
          Effect.annotateLogs({ kind, messageId: message.id })
        ),
    });
  })
);
