import { describe, expect, test } from "bun:test";
import type { TrackingRow } from "@avazal/chat/repositories/messages/chat-tracking";
import { AgentRunId } from "@avazal/schema/agents/runs/ids";
import type { ReactionSignals } from "@avazal/schema/assistant/home";
import {
  DEFAULT_REACTION_SIGNALS,
  DEFAULT_REACTION_TRIGGERS,
} from "@avazal/schema/assistant/reactions";
import type { TrackStage } from "@avazal/schema/assistant/tracking";
import { ChatPreferencesPatch } from "@avazal/schema/chat/messages/saved";
import { MemberId } from "@avazal/schema/principal";
import { Either, Option, Schema } from "effect";
import {
  advance,
  type SignalState,
  signalStateOf,
  signalsFor,
  stageOf,
  type TrackEvent,
  verbOf,
  viewOf,
} from "../../src/domain/assistant/tracking";

const NO_SIGNALS: SignalState = {
  claimed: false,
  working: false,
  shipped: false,
  failed: false,
  watching: false,
};

const ada = Schema.decodeSync(MemberId)("mem_ada");
const sam = Schema.decodeSync(MemberId)("mem_sam");
const key = {
  organizationId: "org_1",
  conversationId: "chcv_support",
  messageId: "1764339360.000900",
  workspaceId: "chws_1",
};
const t1 = new Date("2026-11-29T04:05:00Z");

const after = (row: Option.Option<TrackingRow>, ...events: TrackEvent[]) =>
  events.reduce(
    (current, event) =>
      Option.orElse(advance(key, current, event, t1), () => current),
    row
  );

const claimedByAda = after(Option.none(), { _tag: "Claimed", by: ada });
const pr = {
  url: "https://github.com/acme/app/pull/12",
  number: 12,
  repo: "acme/app",
};

const stage = (row: Option.Option<TrackingRow>) =>
  Option.map(row, stageOf).pipe(Option.getOrNull);

describe("tracking transitions", () => {
  test.each<
    [string, Option.Option<TrackingRow>, TrackEvent, TrackStage | null]
  >([
    [
      "claim opens a claimed row",
      Option.none(),
      { _tag: "Claimed", by: ada },
      "claimed",
    ],
    [
      "a 🤖 start opens a claimed row",
      Option.none(),
      { _tag: "Started", by: ada, runId: "arun_1" },
      "claimed",
    ],
    ["watch opens an open row", Option.none(), { _tag: "Watched" }, "open"],
    ["done on nothing stores nothing", Option.none(), { _tag: "Done" }, null],
    [
      "shipped on nothing stores nothing",
      Option.none(),
      { _tag: "Shipped", at: t1 },
      null,
    ],
    [
      "released on nothing stores nothing",
      Option.none(),
      { _tag: "Released", by: ada },
      null,
    ],
    [
      "shipped moves claimed to shipped",
      claimedByAda,
      { _tag: "Shipped", at: t1 },
      "shipped",
    ],
    [
      "told moves shipped to told",
      after(claimedByAda, { _tag: "Shipped", at: t1 }),
      { _tag: "Told", at: t1, draftId: "d1" },
      "told",
    ],
    [
      "done closes any stage",
      after(claimedByAda, { _tag: "Shipped", at: t1 }),
      { _tag: "Done" },
      "done",
    ],
    [
      "RX-07: the owner's removed 👀 reopens the row",
      claimedByAda,
      { _tag: "Released", by: ada },
      "open",
    ],
  ])("%s", (_, before, event, expected) => {
    expect(stage(after(before, event))).toBe(expected);
  });

  test("a no-op event writes nothing", () => {
    expect(
      Option.isNone(
        advance(key, claimedByAda, { _tag: "Claimed", by: ada }, t1)
      )
    ).toBe(true);
    expect(
      Option.isNone(advance(key, claimedByAda, { _tag: "Watched" }, t1))
    ).toBe(true);
    expect(
      Option.isNone(
        advance(key, claimedByAda, { _tag: "Released", by: sam }, t1)
      )
    ).toBe(true);
  });

  test("RX-06: a second 👀 by another member doesn't steal the claim", () => {
    const row = after(claimedByAda, { _tag: "Claimed", by: sam });
    expect(Option.map(row, ({ ownerMemberId }) => ownerMemberId)).toEqual(
      Option.some(ada)
    );
    expect(
      Option.isNone(
        advance(key, claimedByAda, { _tag: "Claimed", by: sam }, t1)
      )
    ).toBe(true);
  });

  test("a start on someone else's claim keeps the owner and links the run", () => {
    const row = Option.getOrThrow(
      after(claimedByAda, { _tag: "Started", by: sam, runId: "arun_2" })
    );
    expect([row.ownerMemberId, row.runId]).toEqual([ada, "arun_2"]);
  });

  test("released then claimed by someone else hands the claim over", () => {
    const row = after(
      claimedByAda,
      { _tag: "Released", by: ada },
      { _tag: "Claimed", by: sam }
    );
    expect(Option.map(row, ({ ownerMemberId }) => ownerMemberId)).toEqual(
      Option.some(sam)
    );
  });

  test("links set the pull request, issue and run", () => {
    const row = Option.getOrThrow(
      after(
        claimedByAda,
        { _tag: "Linked", pullRequest: pr },
        { _tag: "IssueLinked", issueId: "ENG-12" },
        { _tag: "RunLinked", runId: "arun_3" }
      )
    );
    expect([
      row.pullRequestUrl,
      row.pullRequestNumber,
      row.repo,
      row.linearIssueId,
      row.runId,
    ]).toEqual([pr.url, 12, "acme/app", "ENG-12", "arun_3"]);
  });

  test("the view carries stage, owner, run and pull request", () => {
    const row = Option.getOrThrow(
      after(
        claimedByAda,
        { _tag: "RunLinked", runId: "arun_3" },
        { _tag: "Linked", pullRequest: pr }
      )
    );
    expect(viewOf(row, true)).toEqual({
      ref: {
        source: "chat",
        conversationId: key.conversationId,
        id: key.messageId,
      },
      stage: "claimed",
      working: true,
      owner: ada,
      runId: Schema.decodeSync(AgentRunId)("arun_3"),
      pullRequest: { ...pr, merged: false },
    });
  });
});

const signals = (
  overrides: Partial<
    Record<keyof SignalState, Partial<ReactionSignals["claimed"]>>
  >
): ReactionSignals => ({
  claimed: { ...DEFAULT_REACTION_SIGNALS.claimed, ...overrides.claimed },
  working: { ...DEFAULT_REACTION_SIGNALS.working, ...overrides.working },
  shipped: { ...DEFAULT_REACTION_SIGNALS.shipped, ...overrides.shipped },
  failed: { ...DEFAULT_REACTION_SIGNALS.failed, ...overrides.failed },
  watching: { ...DEFAULT_REACTION_SIGNALS.watching, ...overrides.watching },
});

const inChannel = { shared: false, botInChannel: true };
const claimedState = signalStateOf(
  claimedByAda,
  { working: false, failed: false },
  false
);

describe("signalsFor", () => {
  test("RX-01: nothing goes on the message by default", () => {
    expect(
      signalsFor(NO_SIGNALS, claimedState, DEFAULT_REACTION_SIGNALS, inChannel)
    ).toEqual([]);
  });

  test("turning on claimed adds its emoji as the chosen identity, and losing the claim removes it", () => {
    const prefs = signals({ claimed: { enabled: true } });
    expect(signalsFor(NO_SIGNALS, claimedState, prefs, inChannel)).toEqual([
      { event: "claimed", emoji: "raised_hand", as: "user", on: true },
    ]);
    expect(signalsFor(claimedState, NO_SIGNALS, prefs, inChannel)).toEqual([
      { event: "claimed", emoji: "raised_hand", as: "user", on: false },
    ]);
  });

  test("RX-08: claimed in a shared channel without sharedChannels adds nothing", () => {
    const shared = { shared: true, botInChannel: true };
    expect(
      signalsFor(
        NO_SIGNALS,
        claimedState,
        signals({ claimed: { enabled: true } }),
        shared
      )
    ).toEqual([]);
    expect(
      signalsFor(
        NO_SIGNALS,
        claimedState,
        signals({ claimed: { enabled: true, sharedChannels: true } }),
        shared
      )
    ).toHaveLength(1);
  });

  test("RX-09: a bot signal where the bot isn't in the channel is skipped", () => {
    const working = signalStateOf(
      claimedByAda,
      { working: true, failed: false },
      false
    );
    const prefs = signals({ working: { enabled: true } });
    expect(
      signalsFor(claimedState, working, prefs, {
        shared: false,
        botInChannel: false,
      })
    ).toEqual([]);
    expect(signalsFor(claimedState, working, prefs, inChannel)).toEqual([
      { event: "working", emoji: "hammer_and_wrench", as: "bot", on: true },
    ]);
  });

  test("working and failed only count on a claimed row", () => {
    expect(
      signalStateOf(Option.none(), { working: true, failed: true }, true)
    ).toEqual({
      ...NO_SIGNALS,
      watching: true,
    });
  });
});

describe("verbs", () => {
  test("each default trigger emoji maps to its verb, and anything else to none", () => {
    expect(verbOf(DEFAULT_REACTION_TRIGGERS, "eyes")).toEqual(
      Option.some("claim")
    );
    expect(verbOf(DEFAULT_REACTION_TRIGGERS, "robot_face")).toEqual(
      Option.some("run")
    );
    expect(verbOf(DEFAULT_REACTION_TRIGGERS, "bell")).toEqual(
      Option.some("watch")
    );
    expect(verbOf(DEFAULT_REACTION_TRIGGERS, "white_check_mark")).toEqual(
      Option.some("done")
    );
    expect(verbOf(DEFAULT_REACTION_TRIGGERS, "raised_hand")).toEqual(
      Option.none()
    );
  });

  test("RX-04: a signal emoji equal to a verb emoji is rejected by the schema", () => {
    const decode = Schema.decodeUnknownEither(ChatPreferencesPatch);
    expect(
      Either.isLeft(
        decode({
          reactionTriggers: DEFAULT_REACTION_TRIGGERS,
          reactionSignals: signals({
            claimed: { emoji: DEFAULT_REACTION_TRIGGERS.claim },
          }),
        })
      )
    ).toBe(true);
    expect(
      Either.isRight(
        decode({
          reactionTriggers: DEFAULT_REACTION_TRIGGERS,
          reactionSignals: DEFAULT_REACTION_SIGNALS,
        })
      )
    ).toBe(true);
  });
});
