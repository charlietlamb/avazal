import { describe, expect, test } from "bun:test";
import { Either, Schema } from "effect";
import { PAUSE_LABEL } from "./pause-notice";
import { StoredRule, WHEN_SOURCES } from "./sources";
import {
  PauseReason,
  ReportRoute,
  Trigger,
  type TriggerConditions,
  TriggerDraft,
  TriggerSwitch,
  WHEN_ROUTES,
} from "./trigger";

const message = (where: string) => ({
  _tag: "Message",
  conditions: [{ fieldId: "where", op: { _tag: "Is", values: [where] } }],
});

const schedule = {
  _tag: "Schedule",
  days: ["monday", "friday"],
  at: "09:00",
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
          when: { _tag: "Message", conditions: [] },
        })
      )
    ).toBe(true);
    expect(
      Either.isLeft(
        decode({
          ...draft("team", "C_support"),
          when: {
            _tag: "Message",
            conditions: [{ fieldId: "status", op: { _tag: "Empty" } }],
          },
        })
      )
    ).toBe(true);
  });

  test("has no mode: triggers always run while on", () => {
    expect(Object.keys(Trigger.fields)).not.toContain("mode");
  });

  test("accepts a schedule with declared reads and no routes", () => {
    const decoded = Either.getOrThrow(
      decode({ ...draft("personal", "@dms"), when: schedule })
    );
    expect(decoded.when._tag).toBe("Schedule");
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
  const conditions: TriggerConditions = [
    { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
  ];

  test("reads a 0106 row as a Message rule with the default route (LG-02)", () => {
    expect(decodeRule({ when: conditions })).toEqual({
      when: { _tag: "Message", conditions },
      routes: [{ _tag: "Thread", mode: "draft" }],
    });
  });

  test("reads a retired label condition as a topic", () => {
    const label = { _tag: "Is", values: ["billing"] } as const;
    expect(
      decodeRule({ when: [{ fieldId: "label", op: label }] }).when
    ).toEqual({
      _tag: "Message",
      conditions: [{ fieldId: "about", op: label }],
    });
  });

  test("keeps the stored routes of a message row", () => {
    expect(
      decodeRule({ kind: "message", when: conditions, routes: [] })
    ).toEqual({
      when: { _tag: "Message", conditions },
      routes: [],
    });
  });

  test("reads a schedule row with no routes and no reads", () => {
    expect(
      decodeRule({
        kind: "schedule",
        when: null,
        schedule: { days: ["monday"], at: "08:00" },
      })
    ).toEqual({
      when: { _tag: "Schedule", days: ["monday"], at: "08:00", reads: [] },
      routes: [],
    });
  });

  test("encodes a rule back to its row", () => {
    const rule = decodeRule({ when: conditions });
    expect(Schema.encodeSync(StoredRule)(rule)).toEqual({
      kind: "message",
      when: conditions,
      routes: [{ _tag: "Thread", mode: "draft" }],
    });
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
          _tag: "Message",
          conditions: [{ fieldId: "label", op: { _tag: "Is", values: ["x"] } }],
        },
      })._tag
    ).toBe("Left");
    expect("label" in WHEN_SOURCES.message.describeFields).toBe(false);
  });
});
