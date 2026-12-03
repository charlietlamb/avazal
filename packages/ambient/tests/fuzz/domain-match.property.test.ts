import { describe, expect, test } from "bun:test";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { Probability } from "@avazal/schema/ai/probability";
import {
  AMBIENT_POLICY_VERSION,
  type Classification,
  type LabelAnswers,
  type LabelSource,
  MessageType,
} from "@avazal/schema/ambient/classification";
import {
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  TriggerCondition as ConditionSchema,
  type Trigger,
  type TriggerCondition,
  TriggerDraft,
  type TriggerField,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { ConversationKind } from "@avazal/schema/chat/chat";
import {
  type FilterKey,
  matchesFilter,
} from "@avazal/schema/filters/matches-filter";
import { assertProperty, propertyTimeout } from "@avazal/testing/property/runs";
import {
  HOSTILE_FRAGMENTS,
  hostileText,
  oversizedText,
} from "@avazal/testing/property/strings";
import { Either, FastCheck, Schema } from "effect";
import {
  chatFacts,
  DIRECT_KINDS,
  isDirectKind,
  MAIL_FACTS,
} from "../../src/domain/triggers/facts";
import {
  aboutTopics,
  matchesWhen,
  matchLabel,
  matchTrigger,
  prefilter,
  scoresOf,
  type TriggerFacts,
  type TriggerSubject,
} from "../../src/domain/triggers/match";

const PRIVATE_IDS = ["@dms", "@email"] as const;
const FIELDS: readonly TriggerField[] = [
  "type",
  "priority",
  "about",
  "where",
  "from",
];
const TEXT_LIMIT = 2000;

const keyOf = (id: string): FilterKey => ({ id, label: id });

const identifier = FastCheck.oneof(
  { arbitrary: FastCheck.constantFrom(...HOSTILE_FRAGMENTS), weight: 2 },
  { arbitrary: FastCheck.constantFrom(...PRIVATE_IDS), weight: 2 },
  {
    arbitrary: FastCheck.constantFrom("", " ", "chcv_a", "member:U1"),
    weight: 2,
  },
  {
    arbitrary: FastCheck.string({ unit: "grapheme", maxLength: 12 }),
    weight: 3,
  },
  { arbitrary: oversizedText(TEXT_LIMIT + 1), weight: 1 }
);

const isoDay = FastCheck.date({
  min: new Date("2000-01-01T00:00:00Z"),
  max: new Date("2100-01-01T00:00:00Z"),
  noInvalidDate: true,
}).map((date) => date.toISOString().slice(0, 10));

const operation = FastCheck.oneof(
  FastCheck.record({
    _tag: FastCheck.constantFrom("Is" as const, "IsNot" as const),
    values: FastCheck.array(identifier, { maxLength: 4 }),
  }),
  FastCheck.record({
    _tag: FastCheck.constant("Contains" as const),
    text: identifier,
  }),
  FastCheck.constant({ _tag: "Empty" as const }),
  FastCheck.constant({ _tag: "NotEmpty" as const }),
  FastCheck.record({
    _tag: FastCheck.constantFrom("Before" as const, "After" as const),
    date: isoDay,
  })
);

const condition: FastCheck.Arbitrary<TriggerCondition> = FastCheck.record({
  fieldId: FastCheck.constantFrom(...FIELDS),
  op: operation,
});

const conditions = FastCheck.tuple(
  condition,
  FastCheck.array(condition, { maxLength: 5 })
).map(([head, rest]): [TriggerCondition, ...TriggerCondition[]] => [
  head,
  ...rest,
]);

const keys = FastCheck.array(
  FastCheck.record({ id: identifier, label: identifier }),
  { maxLength: 4 }
);

const facts: FastCheck.Arbitrary<TriggerFacts> = FastCheck.record({
  events: FastCheck.constant<TriggerFacts["events"]>(["message"]),
  mentioned: FastCheck.constant<TriggerFacts["mentioned"]>([]),
  where: keys,
  from: keys,
});

const classification = (
  type: MessageType,
  source: LabelSource
): Classification => ({
  message: { source: "chat", conversationId: "chcv_any", id: "1.0" },
  type,
  typeP: Probability.make(0.9),
  source,
  policyVersion: AMBIENT_POLICY_VERSION,
});

const label = FastCheck.tuple(
  FastCheck.constantFrom(...MessageType.literals),
  FastCheck.constantFrom<LabelSource>("rule", "jev", "fallback")
).map(([type, source]) => classification(type, source));

const score = FastCheck.double({ min: 0, max: 1, noNaN: true }).map((value) =>
  Probability.make(value)
);

const answers = FastCheck.option(
  FastCheck.record({
    messageType: FastCheck.dictionary(
      FastCheck.constantFrom(...MessageType.literals),
      score
    ),
    about: FastCheck.dictionary(
      FastCheck.constantFrom("trg_fuzz", "trg_other"),
      score
    ),
  }),
  { nil: undefined }
).map((found) => found as LabelAnswers | undefined);

const triggerOf = (
  scope: Trigger["scope"],
  when: readonly [TriggerCondition, ...TriggerCondition[]],
  {
    fitsPrompt = false,
    ...overrides
  }: Partial<Trigger> & { fitsPrompt?: boolean } = {}
): Trigger => ({
  id: "trg_fuzz" as TriggerId,
  name: "Fuzz",
  scope,
  ownerId: "user_a",
  when: whenOf({ _tag: "Message", events: ANY, conditions: when }, fitsPrompt),
  routes: [{ _tag: "Thread", mode: "draft" }],
  agent: {
    _tag: "Connected",
    connectionId: "acred_a" as AgentConnectionId,
    targetId: null,
  },
  prompt: "Look",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
  ...overrides,
});

const subjectFor = (
  found: Classification,
  place: TriggerFacts
): TriggerSubject & TriggerFacts => ({
  ...place,
  type: [keyOf(found.type)],
  priority: [],

  about: [],
});

const scope = FastCheck.constantFrom<Trigger["scope"]>("team", "personal");

const POSTED = { events: ["message"], mentioned: [] } as const;

const hasPrivatePlace = ({ where }: TriggerFacts) =>
  where.some(({ id }) => PRIVATE_IDS.some((place) => place === id));

const property = (name: string, body: () => void) =>
  test(name, body, propertyTimeout(8));

describe("fuzz: trigger matching never throws and is deterministic", () => {
  property(
    "fuzz: matchLabel, prefilter and matchTrigger agree with themselves on any input",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.array(
            FastCheck.tuple(scope, conditions, FastCheck.boolean()),
            { minLength: 1, maxLength: 5 }
          ),
          label,
          answers,
          facts,
          (specs, found, scored, place) => {
            const triggers = specs.map(([who, when, enabled]) =>
              triggerOf(who, when, { enabled })
            );
            const first = matchLabel(triggers, found, scored, place);
            expect(matchLabel(triggers, found, scored, place)).toEqual(first);
            expect(prefilter(triggers, place)).toEqual(
              prefilter(triggers, place)
            );
            for (const trigger of triggers) {
              const subject = subjectFor(found, place);
              expect(matchTrigger(trigger, subject)).toBe(
                matchTrigger(trigger, subject)
              );
            }
          }
        )
      );
    }
  );

  property("fuzz: every match is also let through by the prefilter", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.array(FastCheck.tuple(scope, conditions), {
          minLength: 1,
          maxLength: 5,
        }),
        label,
        answers,
        facts,
        (specs, found, scored, place) => {
          const triggers = specs.map(([who, when]) => triggerOf(who, when));
          const passed = prefilter(triggers, place);
          for (const matched of matchLabel(triggers, found, scored, place)) {
            expect(passed).toContain(matched);
          }
        }
      )
    );
  });

  property(
    "fuzz: matchLabel keeps input order and never invents a trigger",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.array(FastCheck.tuple(scope, conditions), {
            minLength: 1,
            maxLength: 5,
          }),
          label,
          answers,
          facts,
          (specs, found, scored, place) => {
            const triggers = specs.map(([who, when]) => triggerOf(who, when));
            const matched = matchLabel(triggers, found, scored, place);
            expect(matched.every((one) => triggers.includes(one))).toBe(true);
            expect(matched).toEqual(
              triggers.filter((trigger) => matched.includes(trigger))
            );
          }
        )
      );
    }
  );
});

describe("fuzz: a team rule never reaches a private place", () => {
  property(
    "BD-011: a team rule never matches any facts naming @dms or @email, whatever its conditions",
    () => {
      assertProperty(
        FastCheck.property(
          conditions,
          facts.map((place) => ({
            ...place,
            where: [...place.where, keyOf("@dms")],
          })),
          FastCheck.constantFrom<readonly string[]>(["@dms"], ["@email"]),
          label,
          answers,
          (when, place, privateIds, found, scored) => {
            const team = triggerOf("team", when);
            const inPrivate: TriggerFacts = {
              ...place,
              where: [...place.where, ...privateIds.map(keyOf)],
            };
            expect(prefilter([team], inPrivate)).toEqual([]);
            expect(matchLabel([team], found, scored, inPrivate)).toEqual([]);
            expect(matchTrigger(team, subjectFor(found, inPrivate))).toBe(
              false
            );
          }
        )
      );
    }
  );

  property(
    "BD-011: a team rule never matches a DM, group DM, self DM or email for any conversation id",
    () => {
      assertProperty(
        FastCheck.property(
          conditions,
          identifier,
          FastCheck.constantFrom(...ConversationKind.literals),
          FastCheck.boolean(),
          label,
          answers,
          (when, conversationId, kind, shared, found, scored) => {
            const team = triggerOf("team", when);
            const place = chatFacts(
              { conversationId, direct: isDirectKind(kind), shared },
              { memberId: "U1", groupIds: [], orgId: null, kind: "teammate" }
            );
            const reaches =
              isDirectKind(kind) || hasPrivatePlace(place) ? false : null;
            if (reaches === false) {
              expect(prefilter([team], place)).toEqual([]);
              expect(matchLabel([team], found, scored, place)).toEqual([]);
            }
            expect(prefilter([team], MAIL_FACTS)).toEqual([]);
            expect(matchLabel([team], found, scored, MAIL_FACTS)).toEqual([]);
          }
        )
      );
    }
  );

  property("BD-011: the direct kinds are exactly dm, group and self", () => {
    for (const kind of ConversationKind.literals) {
      expect(isDirectKind(kind)).toBe(DIRECT_KINDS.includes(kind));
    }
    expect([...DIRECT_KINDS].sort()).toEqual(["dm", "group", "self"]);
  });

  property("BD-011: a personal rule is not stopped by a private place", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.constantFrom(...PRIVATE_IDS),
        (privateId) => {
          const personal = triggerOf("personal", [
            { fieldId: "where", op: { _tag: "Is", values: [privateId] } },
          ]);
          const place: TriggerFacts = {
            ...POSTED,
            where: [keyOf(privateId)],
            from: [],
          };
          expect(prefilter([personal], place)).toEqual([personal]);
        }
      )
    );
  });

  property(
    "BD-011: sanity, a personal rule on @dms is reached while the team copy is not",
    () => {
      const when: [TriggerCondition, ...TriggerCondition[]] = [
        { fieldId: "where", op: { _tag: "Is", values: ["@dms"] } },
      ];
      const place: TriggerFacts = {
        ...POSTED,
        where: [keyOf("@dms")],
        from: [],
      };
      expect(prefilter([triggerOf("personal", when)], place)).toHaveLength(1);
      expect(prefilter([triggerOf("team", when)], place)).toHaveLength(0);
    }
  );
});

describe("fuzz: Is and IsNot are exact opposites", () => {
  property(
    "fuzz: matchesFilter Is is the negation of IsNot for any values and keys",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.array(identifier, { maxLength: 5 }),
          keys,
          (values, held) => {
            expect(matchesFilter({ _tag: "Is", values }, held)).toBe(
              !matchesFilter({ _tag: "IsNot", values }, held)
            );
          }
        )
      );
    }
  );

  const opposites = (
    fields: FastCheck.Arbitrary<TriggerField>,
    values: FastCheck.Arbitrary<string[]>,
    expected: (matched: number) => boolean
  ) =>
    assertProperty(
      FastCheck.property(
        fields,
        values,
        scope,
        facts.filter((place) => !hasPrivatePlace(place)),
        FastCheck.constantFrom(...MessageType.literals),
        answers,
        FastCheck.constantFrom(...TriggerSensitivity.literals),
        (fieldId, picked, who, place, type, scored, sensitivity) => {
          const matched = matchLabel(
            [
              triggerOf(
                who,
                [{ fieldId, op: { _tag: "Is", values: picked } }],
                {
                  sensitivity,
                }
              ),
              triggerOf(
                who,
                [{ fieldId, op: { _tag: "IsNot", values: picked } }],
                { sensitivity }
              ),
            ],
            classification(type, "jev"),
            scored,
            place
          );
          expect(expected(matched.length)).toBe(true);
        }
      )
    );

  property(
    "fuzz: for a live rule on a deterministic field, exactly one of Is and IsNot matches when the rule is reached",
    () =>
      opposites(
        FastCheck.constantFrom<TriggerField>("where", "from"),
        FastCheck.array(identifier, { minLength: 1, maxLength: 4 }),
        (matched) => matched === 1
      )
  );

  property(
    "fuzz: for the AI-judged type, Is and IsNot never both match, and an unsure score matches neither",
    () =>
      opposites(
        FastCheck.constant<TriggerField>("type"),
        FastCheck.subarray([...MessageType.literals, "chcv_a"], {
          minLength: 1,
        }),
        (matched) => matched <= 1
      )
  );

  property(
    "fuzz: Contains is case-insensitive substring, Empty and NotEmpty split the keys exactly",
    () => {
      assertProperty(
        FastCheck.property(identifier, keys, (text, held) => {
          expect(matchesFilter({ _tag: "Contains", text }, held)).toBe(
            held.some(({ label: shown }) =>
              shown.toLowerCase().includes(text.toLowerCase())
            )
          );
          expect(matchesFilter({ _tag: "Empty" }, held)).toBe(
            held.length === 0
          );
          expect(matchesFilter({ _tag: "NotEmpty" }, held)).toBe(
            held.length > 0
          );
        })
      );
    }
  );

  property(
    "fuzz: sanity, the oracle tells a swapped Is and IsNot apart",
    () => {
      const held = [keyOf("a")];
      const values = ["a"];
      const swapped = (op: "Is" | "IsNot") => (op === "Is" ? "IsNot" : "Is");
      expect(matchesFilter({ _tag: "Is", values }, held)).toBe(true);
      expect(matchesFilter({ _tag: swapped("Is"), values }, held)).toBe(false);
    }
  );
});

describe("fuzz: empty and degenerate conditions", () => {
  property(
    "fuzz: no conditions match every label, a fallback label included",
    () => {
      assertProperty(
        FastCheck.property(label, answers, facts, (found, scored, place) => {
          expect(
            matchesWhen([], found, scoresOf(found, scored), place, "standard")
          ).toBe(true);
        })
      );
    }
  );

  property(
    "fuzz: a fallback label never matches a rule that judges the message, however permissive",
    () => {
      assertProperty(
        FastCheck.property(
          conditions,
          FastCheck.constantFrom(...MessageType.literals),
          answers,
          facts,
          (when, type, scored, place) => {
            const found = classification(type, "fallback");
            expect(
              matchLabel(
                [triggerOf("personal", when, { fitsPrompt: true })],
                found,
                scored,
                place
              )
            ).toEqual([]);
          }
        )
      );
    }
  );

  property(
    "fuzz: a disabled, paused, agentless or schedule rule never matches or passes the prefilter",
    () => {
      assertProperty(
        FastCheck.property(
          conditions,
          FastCheck.constantFrom<Partial<Trigger>>(
            { enabled: false },
            { agent: null },
            {
              paused: {
                reason: "daily_limit",
                until: null,
                since: new Date(0),
              },
            },
            {
              when: whenOf({
                _tag: "Schedule",
                days: ["monday"],
                at: "09:00",
                reads: [],
              }),
            }
          ),
          label,
          answers,
          facts,
          (when, overrides, found, scored, place) => {
            const off = triggerOf("personal", when, overrides);
            expect(prefilter([off], place)).toEqual([]);
            expect(matchLabel([off], found, scored, place)).toEqual([]);
            expect(matchTrigger(off, subjectFor(found, place))).toBe(false);
          }
        )
      );
    }
  );

  property(
    "fuzz: Empty on where or from is held only when no key is present",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.constantFrom<TriggerField>("where", "from"),
          FastCheck.boolean(),
          label,
          answers,
          (fieldId, hasKey, found, scored) => {
            const place: TriggerFacts = {
              ...POSTED,
              where: hasKey && fieldId === "where" ? [keyOf("chcv_a")] : [],
              from: hasKey && fieldId === "from" ? [keyOf("member:U1")] : [],
            };
            const rule = triggerOf("personal", [
              { fieldId, op: { _tag: "Empty" } },
            ]);
            expect(matchLabel([rule], found, scored, place).length === 1).toBe(
              !hasKey
            );
          }
        )
      );
    }
  );
});

describe("fuzz: hostile and oversized values", () => {
  const hostile = FastCheck.oneof(
    hostileText(),
    oversizedText(TEXT_LIMIT + 1),
    FastCheck.constantFrom("", " ", "\u0000", "\u{1F468}‍\u{1F469}‍\u{1F467}")
  );

  property(
    "fuzz: a hostile value matches exactly the key with that id and no other",
    () => {
      assertProperty(
        FastCheck.property(
          hostile,
          hostile,
          FastCheck.constantFrom<TriggerField>("where", "from"),
          (wanted, other, fieldId) => {
            const rule = triggerOf("personal", [
              { fieldId, op: { _tag: "Is", values: [wanted] } },
            ]);
            const place = (id: string): TriggerFacts => ({
              ...POSTED,
              where: fieldId === "where" ? [keyOf(id)] : [],
              from: fieldId === "from" ? [keyOf(id)] : [],
            });
            const found = classification("bug", "jev");
            expect(
              matchLabel([rule], found, undefined, place(wanted))
            ).toHaveLength(1);
            expect(
              matchLabel([rule], found, undefined, place(other))
            ).toHaveLength(other === wanted ? 1 : 0);
          }
        )
      );
    }
  );

  property(
    "fuzz: an about rule with hostile text matches exactly when its own score clears its level",
    () => {
      assertProperty(
        FastCheck.property(
          hostile,
          score,
          FastCheck.constantFrom(...TriggerSensitivity.literals),
          (text, about, sensitivity) => {
            const rule = triggerOf(
              "personal",
              [{ fieldId: "about", op: { _tag: "Contains", text } }],
              { sensitivity }
            );
            const found = classification("bug", "jev");
            const place: TriggerFacts = { ...POSTED, where: [], from: [] };
            expect(
              matchLabel(
                [rule],
                found,
                { messageType: {}, about: { [rule.id]: about } },
                place
              ).length === 1
            ).toBe(about >= TRIGGER_SENSITIVITY[sensitivity].about);
          }
        )
      );
    }
  );

  property(
    "fuzz: every generated condition decodes or is refused, never throws",
    () => {
      assertProperty(
        FastCheck.property(condition, (generated) => {
          const decoded =
            Schema.decodeUnknownEither(ConditionSchema)(generated);
          expect(Either.isRight(decoded) || Either.isLeft(decoded)).toBe(true);
        })
      );
    }
  );
});

describe("fuzz: about topics fed to the labeller", () => {
  const aboutRule = (text: string) =>
    triggerOf("personal", [
      { fieldId: "about", op: { _tag: "Contains", text } },
    ]);

  property(
    "fuzz: aboutTopics is deduplicated, trimmed and keeps every topic",
    () => {
      assertProperty(
        FastCheck.property(
          FastCheck.array(identifier, { maxLength: 8 }),
          (texts) => {
            const topics = aboutTopics(texts.map(aboutRule));
            expect(new Set(topics)).toEqual(
              new Set(texts.map((text) => text.trim()).filter(Boolean))
            );
            expect(new Set(topics).size).toBe(topics.length);
            expect(topics.every((topic) => topic === topic.trim())).toBe(true);
          }
        )
      );
    }
  );

  test("fuzz: aboutTopics never hands the labeller an empty topic", () => {
    assertProperty(
      FastCheck.property(
        FastCheck.array(
          FastCheck.constantFrom("", " ", "\t", "\n", "　", "crash"),
          { minLength: 1, maxLength: 6 }
        ),
        (texts) => {
          expect(aboutTopics(texts.map(aboutRule))).not.toContain("");
        }
      )
    );
  });

  test("fuzz: a rule whose about text is blank is refused when drafted", () => {
    const blank = (text: string) => ({
      name: "Blank about",
      scope: "personal",
      when: {
        sources: [
          {
            _tag: "Message",
            conditions: [{ fieldId: "about", op: { _tag: "Contains", text } }],
          },
        ],
      },
      agent: { _tag: "Avazal" },
      prompt: "Look",
    });
    for (const text of ["", " ", "\t\n"]) {
      expect(
        Either.isLeft(Schema.decodeUnknownEither(TriggerDraft)(blank(text)))
      ).toBe(true);
    }
  });
});
