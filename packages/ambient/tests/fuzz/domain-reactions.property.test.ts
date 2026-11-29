import { describe, expect, test } from "bun:test";
import { ReactionSignalEvent } from "@avazal/schema/assistant/home";
import {
  DEFAULT_REACTION_SIGNALS,
  DEFAULT_REACTION_TRIGGERS,
  ReactionTriggers,
  ReactionVerb,
} from "@avazal/schema/assistant/reactions";
import { ChatPreferencesPatch } from "@avazal/schema/chat/messages/saved";
import { EmojiName } from "@avazal/schema/slack/ids";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import { emojiName } from "@avazal/testing/property/slack";
import { hostileText } from "@avazal/testing/property/strings";
import { Either, FastCheck, Option, Schema } from "effect";
import { verbOf } from "../../src/domain/assistant/tracking";

const SHAPE = /^[a-z0-9_+-]+(?:::skin-tone-[2-6])?$/;
const SKIN_TONE = /::skin-tone-[2-6]$/;
const FIRST_CHARACTER = /^[a-z0-9]/;

const decodeEmoji = Schema.decodeUnknownEither(EmojiName);
const decodePatch = Schema.decodeUnknownEither(ChatPreferencesPatch);

const VERBS = ReactionVerb.literals;
const EVENTS = ReactionSignalEvent.literals;

const validEmoji = emojiName.filter((name) =>
  Either.isRight(decodeEmoji(name))
);

const triggersOf = (names: readonly string[]) =>
  Schema.decodeUnknownSync(ReactionTriggers)(
    Object.fromEntries(VERBS.map((verb, index) => [verb, names[index]]))
  );

const distinctTriggers = FastCheck.uniqueArray(validEmoji, {
  minLength: VERBS.length,
  maxLength: VERBS.length,
}).map(triggersOf);

const signalsOf = (names: readonly string[]) =>
  Object.fromEntries(
    EVENTS.map((event, index) => [
      event,
      { ...DEFAULT_REACTION_SIGNALS[event], emoji: names[index] },
    ])
  );

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

describe("fuzz: emoji names as reaction triggers", () => {
  property(
    "UX-03: every standard, custom (+ and -) and skin-tone name decodes",
    () => {
      assertProperty(
        FastCheck.property(emojiName, (name) => {
          if (!name.includes("'")) {
            expect(Either.isRight(decodeEmoji(name))).toBe(true);
          }
        })
      );
    }
  );

  property(
    "UX-03: a name decodes only if it is lower-case name characters, one optional skin tone, within 100 characters",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.oneof(
            hostileText(),
            FastCheck.string({ unit: "binary", maxLength: 30 }),
            validEmoji.map((name) => `${name}\n`),
            validEmoji.map((name) => `:${name}:`),
            validEmoji.map((name) => name.toUpperCase()),
            validEmoji.map((name) => `${name}::skin-tone-7`),
            validEmoji.map((name) => `${name}::skin-tone-2::skin-tone-3`),
            FastCheck.constantFrom("", "a".repeat(101), "é", "+1 ", " +1")
          ),
          (name) => {
            const shaped = SHAPE.test(name);
            expect(Either.isRight(decodeEmoji(name))).toBe(
              shaped && name.length <= 100
            );
          }
        )
      );
    }
  );

  property(
    "UX-03: a trigger emoji matches itself exactly and nothing that merely looks like it",
    () => {
      assertProperty(
        FastCheck.property(
          distinctTriggers,
          validEmoji,
          (triggers, reacted) => {
            const found = verbOf(triggers, reacted);
            const owners = VERBS.filter((verb) => triggers[verb] === reacted);
            expect(Option.getOrNull(found)).toBe(owners[0] ?? null);
            for (const verb of VERBS) {
              const own = triggers[verb];
              expect(Option.getOrNull(verbOf(triggers, own))).toBe(verb);
              for (const near of [
                own.toUpperCase(),
                `${own}x`,
                `:${own}:`,
                ` ${own}`,
                `${own}::skin-tone-2`,
                own.replace(SKIN_TONE, ""),
                own.replace(FIRST_CHARACTER, "+"),
              ]) {
                if (
                  near !== own &&
                  !VERBS.some((each) => triggers[each] === near)
                ) {
                  expect(Option.isNone(verbOf(triggers, near))).toBe(true);
                }
              }
            }
          }
        )
      );
    }
  );

  property(
    "UX-03: a custom emoji with + or - and a skin-tone variant are different triggers",
    () => {
      const triggers = triggersOf(["+1", "-1", "wave::skin-tone-2", "wave"]);
      expect(verbOf(triggers, "+1")).toEqual(Option.some("claim"));
      expect(verbOf(triggers, "-1")).toEqual(Option.some("run"));
      expect(verbOf(triggers, "wave::skin-tone-2")).toEqual(
        Option.some("watch")
      );
      expect(verbOf(triggers, "wave")).toEqual(Option.some("done"));
      expect(verbOf(triggers, "wave::skin-tone-3")).toEqual(Option.none());
      expect(verbOf(triggers, "1")).toEqual(Option.none());
    }
  );

  property(
    "UX-03: sanity, the default triggers do not answer to a case or colon variant",
    () => {
      expect(verbOf(DEFAULT_REACTION_TRIGGERS, "EYES")).toEqual(Option.none());
      expect(verbOf(DEFAULT_REACTION_TRIGGERS, ":eyes:")).toEqual(
        Option.none()
      );
      expect(verbOf(DEFAULT_REACTION_TRIGGERS, "eyes")).toEqual(
        Option.some("claim")
      );
    }
  );
});

describe("fuzz: signal emoji and trigger emoji stay apart", () => {
  property(
    "RX-04: a patch is accepted exactly when no signal emoji is a trigger emoji",
    () => {
      assertProperty(
        FastCheck.property(
          distinctTriggers,
          FastCheck.array(
            FastCheck.oneof(
              validEmoji,
              FastCheck.constantFrom("eyes", "robot_face", "bell", "+1")
            ),
            { minLength: EVENTS.length, maxLength: EVENTS.length }
          ),
          (triggers, signalNames) => {
            const clash = signalNames.some((name) =>
              VERBS.some((verb) => triggers[verb] === name)
            );
            const result = decodePatch({
              reactionTriggers: triggers,
              reactionSignals: signalsOf(signalNames),
            });
            expect(Either.isRight(result)).toBe(!clash);
          }
        )
      );
    }
  );

  property(
    "RX-04: sanity, a signal that reuses the claim emoji is refused and a fresh one is accepted",
    () => {
      const patch = (emoji: string) =>
        decodePatch({
          reactionTriggers: DEFAULT_REACTION_TRIGGERS,
          reactionSignals: signalsOf(EVENTS.map(() => emoji)),
        });
      expect(Either.isLeft(patch(DEFAULT_REACTION_TRIGGERS.claim))).toBe(true);
      expect(Either.isRight(patch("sparkles"))).toBe(true);
    }
  );

  test.failing("RX-04: two verbs sharing one trigger emoji are refused instead of the second verb going dead", () => {
    assertProperty(
      FastCheck.property(
        validEmoji,
        FastCheck.constantFrom(...VERBS),
        FastCheck.constantFrom(...VERBS),
        (shared, first, second) => {
          if (first === second) {
            return;
          }
          const names = VERBS.map((verb) =>
            verb === first || verb === second ? shared : `${verb}_only`
          );
          expect(
            Either.isLeft(decodePatch({ reactionTriggers: triggersOf(names) }))
          ).toBe(true);
        }
      )
    );
  });
});
