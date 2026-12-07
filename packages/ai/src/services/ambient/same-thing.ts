import type { FuzzyKind } from "@avazal/ambient/domain/links/decide";
import { SameThing } from "@avazal/ambient/ports/same-thing";
import { Billing } from "@avazal/billing/ports/billing";
import { Jev } from "@avazal/jev/jev";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import { toConversationId, toExternalId } from "@avazal/schema/chat/ids";
import { Cache, Data, Duration, Effect, Layer, Option } from "effect";
import { linkQuestions } from "../../domain/ambient/questions";
import { truncate } from "../../domain/facts/excerpt";
import { neutralizeChat } from "../../domain/prompts/neutralize";
import { ChatArrivals } from "../../repositories/ambient/chat-arrivals";

const EXCERPT_CHARS = 1500;
const EXCERPTS_CACHED = 256;
const CHECKS_CACHED = 1024;
const MEMO_TTL = Duration.minutes(30);

interface Excerpt {
  readonly organizationId: string;
  readonly ref: MessageRef;
}

interface Check {
  readonly candidate: Excerpt;
  readonly kind: FuzzyKind;
  readonly message: Excerpt;
}

const excerptKey = (organizationId: string, ref: MessageRef) =>
  Data.struct({ organizationId, ref: Data.struct(ref) });

const remembered =
  <K, A, E>(cache: Cache.Cache<K, A, E>) =>
  (key: K) =>
    cache.get(key).pipe(Effect.tapErrorCause(() => cache.invalidate(key)));

export const SameThingLive = Layer.effect(
  SameThing,
  Effect.gen(function* () {
    const arrivals = yield* ChatArrivals;
    const jev = yield* Jev;
    const billing = yield* Billing;

    const excerpts = yield* Cache.make({
      capacity: EXCERPTS_CACHED,
      timeToLive: MEMO_TTL,
      lookup: ({ organizationId, ref }: Excerpt) =>
        Effect.suspend(() =>
          ref.source === "chat"
            ? arrivals.load({
                _tag: "ClassifyChat",
                organizationId,
                conversationId: toConversationId(ref.conversationId),
                messageId: toExternalId(ref.id),
              })
            : Effect.succeedNone
        ).pipe(
          Effect.flatten,
          Effect.map(({ text }) =>
            truncate(neutralizeChat(text), EXCERPT_CHARS)
          )
        ),
    });
    const excerpt = remembered(excerpts);

    const checks = yield* Cache.make({
      capacity: CHECKS_CACHED,
      timeToLive: MEMO_TTL,
      lookup: ({ message, candidate, kind }: Check) =>
        Effect.gen(function* () {
          const [text, earlier] = yield* Effect.all([
            excerpt(message),
            excerpt(candidate),
          ]);
          const decision = yield* jev.ask(
            { link: linkQuestions[kind] },
            { message: text, earlier }
          );
          yield* billing.track(
            { id: message.organizationId },
            "classifications"
          );
          return decision.answers.link;
        }),
    });
    const check = remembered(checks);

    return SameThing.of({
      check: (organizationId, message, candidate, kind) =>
        check(
          Data.struct({
            message: excerptKey(organizationId, message),
            candidate: excerptKey(organizationId, candidate),
            kind,
          })
        ).pipe(
          Effect.map(Option.some),
          Effect.catchAllCause(() => Effect.succeedNone),
          Effect.withSpan("SameThing.check"),
          Effect.annotateLogs({
            meter: "same_thing",
            kind,
            messageId: message.id,
          })
        ),
    });
  })
);
