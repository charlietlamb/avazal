import { describe, expect, test } from "bun:test";
import { NEW_GITHUB } from "@avazal/triggers/schema/github-when";
import { Either, Schema } from "effect";
import { PAUSE_LABEL } from "./pause-notice";
import { StoredRule, WHEN_SOURCES } from "./sources";
import {
  PauseReason,
  ReportRoute,
  SourcesWhen,
  Trigger,
  type TriggerConditions,
  TriggerDraft,
  TriggerSwitch,
  WHEN_ROUTES,
} from "./trigger";

const message = (where: string) => ({
  sources: [
    {
      _tag: "Message",
      conditions: [{ fieldId: "where", op: { _tag: "Is", values: [where] } }],
    },
  ],
});

const scheduleSource = {
  _tag: "Schedule",
  days: ["monday", "friday"],
  at: "09:00",
};

const schedule = { sources: [scheduleSource] };

const githubSource = {
  _tag: "Github" as const,
  pullRequests: { _tag: "Any" },
  repositories: { _tag: "Any" },
  branches: { _tag: "Any" },
};

const draft = (scope: string, where: string) => ({
  name: "  Bugs  ",
  scope,
  when: message(where),
  agent: { _tag: "Connected", connectionId: "acred_a", targetId: null },
  prompt: "Find the cause",
});

const decode = Schema.decodeUnknownEither(TriggerDraft);

describe("TriggerDraft", () => {
  test("lets a personal trigger watch DMs and email", () => {
    expect(Either.isRight(decode(draft("personal", "@dms")))).toBe(true);
    expect(Either.isRight(decode(draft("personal", "@email")))).toBe(true);
  });

  test("keeps team triggers out of DMs and email", () => {
    expect(Either.isLeft(decode(draft("team", "@dms")))).toBe(true);
    expect(Either.isLeft(decode(draft("team", "@email")))).toBe(true);
    expect(Either.isRight(decode(draft("team", "C_support")))).toBe(true);
  });

  test("trims the name, rejects unknown fields and takes no conditions as every message", () => {
    const decoded = decode(draft("team", "C_support"));
    expect(Either.getOrThrow(decoded).name).toBe("Bugs");
    expect(
      Either.isRight(
        decode({
          ...draft("team", "C_support"),
          when: { sources: [{ _tag: "Message", conditions: [] }] },
        })
      )
    ).toBe(true);
    expect(
      Either.isLeft(
        decode({
          ...draft("team", "C_support"),
          when: {
            sources: [
              {
                _tag: "Message",
                conditions: [{ fieldId: "status", op: { _tag: "Empty" } }],
              },
            ],
          },
        })
      )
    ).toBe(true);
  });

  test("reads a single source body as its only source and writes the sources shape", () => {
    const decoded = Either.getOrThrow(
      decode({ ...draft("team", "C_support"), when: scheduleSource })
    );
    const only = Schema.decodeUnknownSync(SourcesWhen)(schedule);
    expect(decoded.when).toEqual(only);
    expect(Schema.encodeSync(TriggerDraft)(decoded).when).toEqual(
      Schema.encodeSync(SourcesWhen)(only)
    );
  });

  test("decodes a Message and a Github source together", () => {
    const decoded = Either.getOrThrow(
      decode({
        ...draft("personal", "C_support"),
        when: { sources: [...message("C_support").sources, githubSource] },
      })
    );
    expect(decoded.when.sources.map(({ _tag }) => _tag)).toEqual([
      "Message",
      "Github",
    ]);
    expect(decoded.when.fitsPrompt).toBe(false);
  });

  test("rejects the same source twice", () => {
    const [source] = message("C_support").sources;
    expect(
      Either.isLeft(
        decode({
          ...draft("personal", "C_support"),
          when: { sources: [source, source] },
        })
      )
    ).toBe(true);
  });

  test("accepts a schedule combined with another source", () => {
    expect(
      Either.isRight(
        decode({
          ...draft("personal", "C_support"),
          when: { sources: [scheduleSource, githubSource] },
        })
      )
    ).toBe(true);
  });

  test("keeps a team trigger off direct messages by event", () => {
    const direct = (scope: string) =>
      decode({
        ...draft(scope, "C_support"),
        when: {
          sources: [
            {
              _tag: "Message",
              events: { _tag: "Only", values: ["direct"] },
              conditions: [],
            },
          ],
        },
      });
    expect(Either.isLeft(direct("team"))).toBe(true);
    expect(Either.isRight(direct("personal"))).toBe(true);
  });

  test("has no mode: triggers always run while on", () => {
    expect(Object.keys(Trigger.fields)).not.toContain("mode");
  });

  test("accepts a schedule with declared reads and no routes", () => {
    const decoded = Either.getOrThrow(
      decode({ ...draft("personal", "@dms"), when: schedule })
    );
    expect(decoded.when.sources.map(({ _tag }) => _tag)).toEqual(["Schedule"]);
    expect(decoded.routes).toBeUndefined();
  });
});

describe("report routes (D4)", () => {
  const withRoutes = (when: unknown, routes: unknown) =>
    decode({ ...draft("personal", "C_support"), when, routes });

  test("rejects a Thread route on a schedule, draft or post", () => {
    for (const mode of ["draft", "post"]) {
      expect(
        Either.isLeft(withRoutes(schedule, [{ _tag: "Thread", mode }]))
      ).toBe(true);
    }
  });

  test("allows Thread on a message rule and Channel on a schedule", () => {
    expect(
      Either.isRight(
        withRoutes(message("C_support"), [{ _tag: "Thread", mode: "post" }])
      )
    ).toBe(true);
    expect(
      Either.isRight(
        withRoutes(schedule, [
          { _tag: "Channel", conversationId: "chcv_eng", mode: "post" },
        ])
      )
    ).toBe(true);
  });

  test("defaults the mode to draft", () => {
    expect(Schema.decodeUnknownSync(ReportRoute)({ _tag: "Thread" })).toEqual({
      _tag: "Thread",
      mode: "draft",
    });
  });

  test("the registry offers a schedule no Thread and no default route", () => {
    expect(WHEN_SOURCES.schedule.allowedRoutes).not.toContain("Thread");
    expect(WHEN_SOURCES.schedule.defaultRoutes).toEqual([]);
    expect(WHEN_SOURCES.message.defaultRoutes).toEqual([
      { _tag: "Thread", mode: "draft" },
    ]);
    expect(WHEN_SOURCES.message.allowedRoutes).toEqual(
      WHEN_ROUTES.message.allowedRoutes
    );
  });

  test("has no Dm or InApp route (RD-09)", () => {
    const decodeRoute = Schema.decodeUnknownEither(ReportRoute);
    expect(Either.isLeft(decodeRoute({ _tag: "Dm" }))).toBe(true);
    expect(Either.isLeft(decodeRoute({ _tag: "InApp" }))).toBe(true);
  });
});

describe("pause reasons", () => {
  test("old reasons still decode and no_credits is new (LG-05, TP-10)", () => {
    const decodeReason = Schema.decodeUnknownEither(PauseReason);
    for (const reason of ["daily_limit", "key_broken", "no_credits"]) {
      expect(Either.isRight(decodeReason(reason))).toBe(true);
    }
    expect(PAUSE_LABEL.no_credits).toBe("No credits");
  });
});

describe("StoredRule", () => {
  const decodeRule = Schema.decodeUnknownSync(StoredRule);
  const encodeRule = Schema.encodeSync(StoredRule);
  const conditions: TriggerConditions = [
    { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
  ];
  const messageRow = {
    sources: ["message"],
    when: conditions,
    events: { _tag: "Any" },
    schedule: null,
    github: null,
    fitsPrompt: false,
    routes: [{ _tag: "Thread", mode: "draft" }],
  };

  test("reads a message row with its default route and every event", () => {
    expect(decodeRule(messageRow)).toEqual({
      when: {
        sources: [{ _tag: "Message", events: { _tag: "Any" }, conditions }],
        fitsPrompt: false,
      },
      routes: [{ _tag: "Thread", mode: "draft" }],
    });
  });

  test("reads a retired label condition as a topic and a prompt condition as fitsPrompt", () => {
    const label = { _tag: "Is", values: ["billing"] } as const;
    const rule = decodeRule({
      ...messageRow,
      when: [
        { fieldId: "label", op: label },
        { fieldId: "prompt", op: { _tag: "Empty" } },
      ],
    });
    expect(rule.when.fitsPrompt).toBe(true);
    expect(rule.when.sources).toEqual([
      {
        _tag: "Message",
        events: { _tag: "Any" },
        conditions: [{ fieldId: "about", op: label }],
      },
    ]);
  });

  test("keeps the stored routes of a message row", () => {
    expect(decodeRule({ ...messageRow, routes: [] }).routes).toEqual([]);
  });

  test("reads a schedule row with no routes and no reads", () => {
    expect(
      decodeRule({
        ...messageRow,
        sources: ["schedule"],
        when: null,
        schedule: { days: ["monday"], at: "08:00" },
        routes: [],
      })
    ).toEqual({
      when: {
        sources: [
          { _tag: "Schedule", days: ["monday"], at: "08:00", reads: [] },
        ],
        fitsPrompt: false,
      },
      routes: [],
    });
  });

  test("reads a github row", () => {
    expect(
      decodeRule({
        ...messageRow,
        sources: ["github"],
        when: null,
        github: {
          pullRequests: { _tag: "Any" },
          repositories: { _tag: "Any" },
          branches: { _tag: "Any" },
        },
        routes: [],
      }).when.sources
    ).toEqual([NEW_GITHUB]);
  });

  test("round-trips message, schedule and github rows", () => {
    const github = {
      pullRequests: { _tag: "Only", values: ["opened", "merged"] },
      repositories: { _tag: "Any" },
      branches: { _tag: "Only", values: ["main"] },
    };
    const rows = [
      { ...messageRow, fitsPrompt: true },
      { ...messageRow, events: { _tag: "Only", values: ["mention", "reply"] } },
      {
        ...messageRow,
        sources: ["schedule"],
        when: null,
        events: null,
        schedule: { days: ["monday"], at: "08:00", reads: [] },
        routes: [],
      },
      { ...messageRow, sources: ["message", "github"], github },
    ];
    for (const row of rows) {
      const encoded: unknown = encodeRule(decodeRule(row));
      expect(encoded).toEqual(row);
    }
  });
});

describe("suggested", () => {
  test("is read-only: write payloads drop it", () => {
    const written = { ...draft("personal", "C_support"), suggested: true };
    expect(Either.getOrThrow(decode(written))).not.toHaveProperty("suggested");
    expect(
      Schema.decodeUnknownSync(TriggerSwitch)({
        enabled: false,
        suggested: true,
      })
    ).toEqual({ enabled: false });
  });
});

describe("label condition", () => {
  test("is not a trigger field and is not described", () => {
    expect(
      Schema.decodeUnknownEither(TriggerDraft)({
        ...draft("team", "C_support"),
        when: {
          sources: [
            {
              _tag: "Message",
              conditions: [
                { fieldId: "label", op: { _tag: "Is", values: ["x"] } },
              ],
            },
          ],
        },
      })._tag
    ).toBe("Left");
    expect("label" in WHEN_SOURCES.message.describeFields).toBe(false);
  });
});
