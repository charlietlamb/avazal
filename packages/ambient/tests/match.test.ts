import { describe, expect, test } from "bun:test";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { Probability } from "@avazal/schema/ai/probability";
import type {
  Classification,
  LabelAnswers,
} from "@avazal/schema/ambient/classification";
import {
  DEFAULT_AMBIENT_POLICY,
  NEAR_MISS_FLOOR,
  TRIGGER_SENSITIVITY,
  TriggerSensitivity,
} from "@avazal/schema/ambient/policy";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import type {
  Trigger,
  TriggerCondition,
} from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { chatFacts, MAIL_FACTS } from "../src/domain/triggers/facts";
import {
  aboutTopics,
  firedAt,
  matchLabel,
  matchTrigger,
  nearMisses,
  prefilter,
  promptTexts,
  type TriggerFacts,
  type TriggerSubject,
} from "../src/domain/triggers/match";

const is = (
  fieldId: TriggerCondition["fieldId"],
  ...values: string[]
): TriggerCondition => ({ fieldId, op: { _tag: "Is", values } });

const isNot = (
  fieldId: TriggerCondition["fieldId"],
  ...values: string[]
): TriggerCondition => ({ fieldId, op: { _tag: "IsNot", values } });

const about = (text: string): TriggerCondition => ({
  fieldId: "about",
  op: { _tag: "Contains", text },
});

const makeTrigger = (
  when: readonly [TriggerCondition, ...TriggerCondition[]],
  {
    fitsPrompt = false,
    ...overrides
  }: Partial<Trigger> & { fitsPrompt?: boolean } = {}
): Trigger => ({
  id: "trg_test" as TriggerId,
  name: "Bugs",
  scope: "team",
  ownerId: "user_a",
  when: {
    sources: [{ _tag: "Message", events: ANY, conditions: when }],
    fitsPrompt,
  },
  routes: [{ _tag: "Thread", mode: "draft" }],
  agent: {
    _tag: "Connected",
    connectionId: "acred_a" as AgentConnectionId,
    targetId: null,
  },
  prompt: "Find the cause",
  enabled: true,
  paused: null,
  lastRunAt: null,
  sensitivity: "standard",
  suggested: false,
  ...overrides,
});

const key = (id: string) => ({ id, label: id });

type Subject = TriggerSubject & Pick<TriggerFacts, "events" | "mentioned">;

const subject = (parts: Partial<Subject> = {}): Subject => ({
  type: [key("bug")],
  priority: [key("urgent")],

  about: [],
  events: ["message"],
  mentioned: [],
  where: [key("C_support")],
  from: [key("member:U_priya"), key("team:S_eng")],
  ...parts,
});

describe("matchTrigger", () => {
  test.each([
    ["type", is("type", "bug"), true],
    ["type miss", is("type", "question"), false],
    ["priority", is("priority", "urgent", "attention"), true],
    ["channel", is("where", "C_support"), true],
    ["channel miss", is("where", "C_random"), false],
    [
      "not a channel",
      { fieldId: "where", op: { _tag: "IsNot", values: ["C_support"] } },
      false,
    ],
    ["person", is("from", "member:U_priya"), true],
    ["team", is("from", "team:S_eng"), true],
    ["person miss", is("from", "member:U_sam"), false],
    ["about", about("billing"), false],
  ] as const)("%s", (_name, condition, expected) => {
    expect(matchTrigger(makeTrigger([condition]), subject())).toBe(expected);
  });

  test("matches an answered about", () => {
    const matching = subject({ about: [key("billing outage")] });
    expect(matchTrigger(makeTrigger([about("Billing outage")]), matching)).toBe(
      true
    );
  });

  test("ANDs every condition", () => {
    const trigger = makeTrigger([is("type", "bug"), is("where", "C_random")]);
    expect(matchTrigger(trigger, subject())).toBe(false);
  });

  test("a disabled, paused or agentless trigger never matches", () => {
    const when = [is("type", "bug")] as const;
    for (const overrides of [
      { enabled: false },
      { paused: { reason: "daily_limit", until: null, since: new Date(0) } },
      { agent: null },
    ] satisfies Partial<Trigger>[]) {
      expect(matchTrigger(makeTrigger(when, overrides), subject())).toBe(false);
    }
  });
});

describe("prefilter", () => {
  test("keeps live triggers whose where and from hold, ignoring the label", () => {
    const support = makeTrigger([
      is("type", "question"),
      is("where", "C_support"),
    ]);
    const random = makeTrigger([is("where", "C_random")]);
    const off = makeTrigger([is("where", "C_support")], { enabled: false });
    const { where, from, events, mentioned } = subject();
    const facts = { where, from, events, mentioned };
    expect(prefilter([support, random, off], facts)).toEqual([support]);
  });
});

describe("aboutTopics", () => {
  test("asks each topic once, however many rules ask", () => {
    const triggers = [
      makeTrigger([about("billing"), about("refunds")]),
      makeTrigger([about("billing "), about("outages")]),
    ];
    expect(aboutTopics(triggers)).toEqual(["billing", "refunds", "outages"]);
  });
});

describe("matchLabel", () => {
  const label = (overrides: Partial<Classification> = {}): Classification => ({
    message: { source: "chat", conversationId: "chcv_support", id: "1.0" },
    type: "bug",
    typeP: Probability.make(0.9),
    source: "jev",
    policyVersion: DEFAULT_AMBIENT_POLICY.version,
    ...overrides,
  });

  const facts = chatFacts(
    { conversationId: "chcv_support", direct: false, shared: false },
    { memberId: "U_priya", groupIds: ["S_eng"], orgId: null, kind: "teammate" }
  );

  const answers: LabelAnswers = {
    messageType: { bug: Probability.make(0.99) },
    about: { trg_test: Probability.make(0.99) },
  };

  test.each([
    ["type", is("type", "bug"), true],
    ["type miss", is("type", "question"), false],
    ["channel", is("where", "chcv_support"), true],
    ["channel miss", is("where", "chcv_random"), false],
    ["person", is("from", "member:U_priya"), true],
    ["team", is("from", "team:S_eng"), true],
    ["person miss", is("from", "member:U_sam"), false],
    ["direct messages", is("where", "@dms"), false],
    ["answered about", about("checkout"), true],
  ] as const)("%s", (_name, condition, expected) => {
    const trigger = makeTrigger([condition]);
    expect(matchLabel([trigger], label(), answers, facts)).toEqual(
      expected ? [trigger] : []
    );
  });

  test("an about condition without a stored score never matches", () => {
    const trigger = makeTrigger([about("billing")]);
    expect(
      matchLabel([trigger], label(), { ...answers, about: {} }, facts)
    ).toEqual([]);
  });

  test("a disabled trigger never matches", () => {
    const trigger = makeTrigger([is("type", "bug")], { enabled: false });
    expect(matchLabel([trigger], label(), undefined, facts)).toEqual([]);
  });

  const fallback = label({
    type: "other",
    typeP: Probability.make(0),
    source: "fallback",
  });

  test("a fallback label matches nothing judged, but still a where-only trigger", () => {
    const where = makeTrigger([is("where", "chcv_support")]);
    const judged = [
      makeTrigger([is("type", "other")]),
      makeTrigger([about("checkout")]),
      makeTrigger([is("where", "chcv_support")], { fitsPrompt: true }),
    ];
    expect(matchLabel([where, ...judged], fallback, answers, facts)).toEqual([
      where,
    ]);
    expect(nearMisses(judged, fallback, answers, facts)).toEqual([]);
  });

  test.each([
    ["a short message", label({ source: "rule", type: "other" })],
    ["a fallback label", fallback],
  ] as const)("a where-only trigger fires on %s", (_name, labelled) => {
    const place = makeTrigger([is("where", "chcv_support")]);
    const sender = makeTrigger([is("from", "member:U_priya")]);
    const elsewhere = makeTrigger([is("where", "chcv_random")]);
    expect(
      matchLabel([place, sender, elsewhere], labelled, undefined, facts)
    ).toEqual([place, sender]);
  });

  test("a where-only trigger fires on an app post", () => {
    const app = chatFacts(
      { conversationId: "chcv_support", direct: false, shared: false },
      { memberId: null, groupIds: [], orgId: null, kind: "app" }
    );
    const place = makeTrigger([is("where", "chcv_support")]);
    const person = makeTrigger([is("from", "member:U_priya")]);
    expect(
      matchLabel(
        [place, person],
        label({ source: "rule", type: "other" }),
        undefined,
        app
      )
    ).toEqual([place]);
  });

  test.each([
    ["no where", [is("type", "bug")]],
    ["where is not #random", [isNot("where", "chcv_random")]],
    ["where is the DM itself", [is("where", "chcv_dm")]],
  ] as const)("BD-011: a team trigger with %s never matches a DM", (_name, when) => {
    const dm = chatFacts(
      { conversationId: "chcv_dm", direct: true, shared: false },
      {
        memberId: "U_priya",
        groupIds: ["S_eng"],
        orgId: null,
        kind: "teammate",
      }
    );
    const team = makeTrigger(when);
    const personal = makeTrigger(when, { scope: "personal" });
    expect(prefilter([team, personal], dm)).toEqual([personal]);
    expect(matchLabel([team, personal], label(), undefined, dm)).toEqual([
      personal,
    ]);
  });

  test.each([
    ["a Slack Connect partner", "external", ["external"]],
    ["a guest", "guest", ["external", "guest"]],
    ["a teammate", "teammate", []],
  ] as const)("%s is from %j", (_name, kind, outside) => {
    const from = chatFacts(
      { conversationId: "chcv_shared", direct: false, shared: true },
      { memberId: "U_dana", groupIds: [], orgId: "E_acme", kind }
    );
    const senders = ["external", "guest"].filter(
      (sender) =>
        matchLabel([makeTrigger([is("from", sender)])], label(), answers, from)
          .length > 0
    );
    expect(senders).toEqual([...outside]);
  });

  test("a bot is a sender like anyone else", () => {
    const bot = chatFacts(
      { conversationId: "chcv_support", direct: false, shared: false },
      { memberId: "U_deploybot", groupIds: [], orgId: null, kind: "app" }
    );
    const trigger = makeTrigger([is("from", "member:U_deploybot")]);
    expect(matchLabel([trigger], label(), answers, bot)).toEqual([trigger]);
  });

  test("skipping bot messages and thread replies drops them in the place", () => {
    const place = (reply: boolean) => ({
      conversationId: "chcv_support",
      direct: false,
      reply,
      shared: false,
    });
    const person = { memberId: "U_priya", groupIds: [], orgId: null };
    const quiet = makeTrigger([
      is("where", "chcv_support"),
      isNot("where", "@replies"),
      isNot("from", "app"),
    ]);
    const fires = (facts: ReturnType<typeof chatFacts>) =>
      matchLabel([quiet], label(), answers, facts).length > 0;
    expect(
      fires(chatFacts(place(false), { ...person, kind: "teammate" }))
    ).toBe(true);
    expect(fires(chatFacts(place(true), { ...person, kind: "teammate" }))).toBe(
      false
    );
    expect(fires(chatFacts(place(false), { ...person, kind: "app" }))).toBe(
      false
    );
  });

  test("email is its own place", () => {
    const trigger = makeTrigger([is("where", "@email")], { scope: "personal" });
    expect(
      matchLabel([trigger], label({ type: "question" }), undefined, MAIL_FACTS)
    ).toEqual([trigger]);
  });
});

describe("sensitivity levels", () => {
  const facts = chatFacts(
    { conversationId: "chcv_support", direct: false, shared: false },
    { memberId: "U_priya", groupIds: [], orgId: null, kind: "teammate" }
  );
  const label: Classification = {
    message: { source: "chat", conversationId: "chcv_support", id: "1.0" },
    type: "other",
    typeP: Probability.make(0.5),
    source: "jev",
    policyVersion: DEFAULT_AMBIENT_POLICY.version,
  };
  const between = (low: number, high: number) =>
    Probability.make((low + high) / 2);
  const { strict, standard, relaxed } = TRIGGER_SENSITIVITY;
  const levels = TriggerSensitivity.literals;
  const matchingLevels = (
    when: readonly [TriggerCondition, ...TriggerCondition[]],
    scores: LabelAnswers
  ) =>
    levels.filter(
      (sensitivity) =>
        matchLabel([makeTrigger(when, { sensitivity })], label, scores, facts)
          .length === 1
    );

  test.each([
    [
      "between standard and strict",
      between(standard.type, strict.type),
      ["standard", "relaxed"],
    ],
    ["below relaxed", between(0, relaxed.type), []],
    ["at strict", strict.type, ["strict", "standard", "relaxed"]],
  ] as const)("a bug scoring %s matches only the looser levels", (_name, bug, expected) => {
    expect(
      matchingLevels([is("type", "bug")], { messageType: { bug }, about: {} })
    ).toEqual([...expected]);
  });

  test.each([
    [
      "between standard and strict",
      between(standard.about, strict.about),
      ["standard", "relaxed"],
    ],
    [
      "between relaxed and standard",
      between(relaxed.about, standard.about),
      ["relaxed"],
    ],
    ["below relaxed", between(0, relaxed.about), []],
  ] as const)("an about topic scoring %s matches only the looser levels", (_name, score, expected) => {
    expect(
      matchingLevels([about("billing")], {
        messageType: {},
        about: { trg_test: score },
      })
    ).toEqual([...expected]);
  });

  test("the stored probabilities decide, not the globally collapsed label", () => {
    const scores = {
      messageType: { bug: between(standard.type, strict.type) },
      about: {},
    };
    expect(matchingLevels([is("type", "bug")], scores).length).toBeGreaterThan(
      0
    );
    expect(matchingLevels([is("type", "other")], scores)).toEqual([]);
  });

  test("a deterministic-only trigger matches at every level whatever the scores", () => {
    expect(
      matchingLevels([is("where", "chcv_support")], {
        messageType: {},
        about: {},
      })
    ).toEqual([...levels]);
  });

  test("firedAt records the level and the scores the match relied on", () => {
    const scores: LabelAnswers = {
      messageType: {
        bug: Probability.make(0.96),
        question: Probability.make(0.03),
      },
      about: { trg_test: Probability.make(0.97) },
    };
    expect(
      firedAt(
        makeTrigger([is("type", "bug"), about("billing")], {
          sensitivity: "relaxed",
        }),
        label,
        scores
      )
    ).toEqual({
      sensitivity: "relaxed",
      typeP: Probability.make(0.96),
      aboutP: Probability.make(0.97),
    });
    expect(
      firedAt(makeTrigger([is("where", "chcv_support")]), label, scores)
    ).toEqual({ sensitivity: "standard", typeP: null, aboutP: null });
  });

  const missesAt = (
    sensitivity: Trigger["sensitivity"],
    bug: number,
    when: readonly [TriggerCondition, ...TriggerCondition[]] = [
      is("type", "bug"),
    ]
  ) =>
    nearMisses(
      [makeTrigger(when, { sensitivity })],
      label,
      { messageType: { bug: Probability.make(bug) }, about: {} },
      facts
    );

  test("a strict trigger just under its bar is a near miss that names the level it would fire at", () => {
    const bug = between(standard.type, strict.type);
    expect(missesAt("strict", bug)).toEqual([
      expect.objectContaining({
        wouldFireAt: "standard",
        score: { sensitivity: "strict", typeP: bug, aboutP: null },
      }),
    ]);
    expect(missesAt("strict", between(NEAR_MISS_FLOOR, relaxed.type))).toEqual([
      expect.objectContaining({ wouldFireAt: null }),
    ]);
  });

  test("a match, a score under the floor, a failed deterministic condition or nothing judged is no near miss", () => {
    expect(missesAt("relaxed", strict.type)).toEqual([]);
    expect(missesAt("strict", between(0, NEAR_MISS_FLOOR))).toEqual([]);
    expect(
      missesAt("strict", standard.type, [
        is("type", "bug"),
        is("where", "chcv_elsewhere"),
      ])
    ).toEqual([]);
    expect(missesAt("strict", 0.9, [is("where", "chcv_elsewhere")])).toEqual(
      []
    );
  });
});

describe("a trigger's own words", () => {
  const facts = chatFacts(
    { conversationId: "chcv_support", direct: false, shared: false },
    { memberId: "U_priya", groupIds: [], orgId: null, kind: "teammate" }
  );
  const label: Classification = {
    message: { source: "chat", conversationId: "chcv_support", id: "1.0" },
    type: "other",
    typeP: Probability.make(0.5),
    source: "jev",
    policyVersion: DEFAULT_AMBIENT_POLICY.version,
  };
  const words = "when someone reports a bug, draft a reply in the thread";
  const whenFits = [is("where", "chcv_support")] as const;
  const between = (low: number, high: number) =>
    Probability.make((low + high) / 2);
  const { strict, standard, relaxed } = TRIGGER_SENSITIVITY;
  const scored = (fit: number): LabelAnswers => ({
    messageType: {},
    about: { trg_test: Probability.make(fit) },
  });
  const levelsFiring = (fit: number) =>
    TriggerSensitivity.literals.filter(
      (sensitivity) =>
        matchLabel(
          [
            makeTrigger(whenFits, {
              fitsPrompt: true,
              prompt: words,
              sensitivity,
            }),
          ],
          label,
          scored(fit),
          facts
        ).length === 1
    );

  test.each([
    ["at strict", strict.about, ["strict", "standard", "relaxed"]],
    [
      "between standard and strict",
      between(standard.about, strict.about),
      ["standard", "relaxed"],
    ],
    [
      "between relaxed and standard",
      between(relaxed.about, standard.about),
      ["relaxed"],
    ],
    ["below relaxed", between(0, relaxed.about), []],
  ] as const)("a message fitting the words %s fires only the looser levels", (_name, fit, expected) => {
    expect(levelsFiring(fit)).toEqual([...expected]);
  });

  test("it never passes on known facts or without a score", () => {
    const trigger = makeTrigger(whenFits, { fitsPrompt: true, prompt: words });
    expect(matchLabel([trigger], label, undefined, facts)).toEqual([]);
    expect(
      matchLabel([trigger], label, { messageType: {}, about: {} }, facts)
    ).toEqual([]);
  });

  test("the where prefilter drops other channels before anything is asked", () => {
    const here = makeTrigger(whenFits, { fitsPrompt: true, prompt: words });
    const elsewhere = makeTrigger([is("where", "chcv_random")], {
      fitsPrompt: true,
      prompt: "anything about launches",
    });
    const kept = prefilter([here, elsewhere], facts);
    expect(kept).toEqual([here]);
    expect(promptTexts(kept)).toEqual([words]);
    expect(matchLabel([elsewhere], label, scored(0.99), facts)).toEqual([]);
  });

  test("only triggers that judge their words are asked, each text once", () => {
    const triggers = [
      makeTrigger(whenFits, { fitsPrompt: true, prompt: words }),
      makeTrigger(whenFits, { fitsPrompt: true, prompt: words }),
      makeTrigger(whenFits, {
        fitsPrompt: true,
        prompt: "ping me about launches",
      }),
      makeTrigger([is("where", "chcv_support")], { prompt: "never asked" }),
    ];
    expect(promptTexts(triggers)).toEqual([words, "ping me about launches"]);
  });

  test("firedAt reports the fit as the about score", () => {
    expect(
      firedAt(
        makeTrigger(whenFits, { fitsPrompt: true, prompt: words }),
        label,
        scored(0.93)
      )
    ).toEqual({
      sensitivity: "standard",
      typeP: null,
      aboutP: Probability.make(0.93),
    });
  });

  test("a fit just under the bar is a near miss", () => {
    const fit = between(relaxed.about, standard.about);
    expect(
      nearMisses(
        [
          makeTrigger(whenFits, {
            fitsPrompt: true,
            prompt: words,
            sensitivity: "strict",
          }),
        ],
        label,
        scored(fit),
        facts
      )
    ).toEqual([
      expect.objectContaining({
        wouldFireAt: "relaxed",
        score: { sensitivity: "strict", typeP: null, aboutP: fit },
      }),
    ]);
  });
});
