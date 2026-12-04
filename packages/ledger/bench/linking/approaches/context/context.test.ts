import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import type { JevClient } from "../../arena/contract";
import type { ContextInput } from "./context-input";

type Judge = JevClient["decide"];

import { conversationOf } from "./conversation";
import { decideContext } from "./decide-context";
import { historyOf } from "./history";
import { shortlist } from "./shortlist";

const person = "slack:user:U1";
const work = "work:cursor";
const pr = "github:org/repo/pull/3";
const ticket = "linear:ENG-12";
const event = (
  seq: number,
  minute: number,
  fields: Partial<LinkInput>
): LinkInput => ({
  id: `evt_${String(seq).padStart(26, "0")}`,
  seq,
  organizationId: "org",
  type: "slack.message.posted",
  subject: `slack:T/C/${seq}`,
  actor: person,
  occurredAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
  title: "Slack message",
  data: { ts: String(seq) },
  ...fields,
});
const reply = (seq: number, minute: number, root: string, text: string) =>
  event(seq, minute, {
    type: "slack.message.replied",
    data: { ts: String(seq), thread_ts: root },
    text,
  });
const root = event(2, 10, {
  text: "Cursor restore github.com/org/repo/pull/3",
});
const focus = reply(7, 18, "2", "Esc still does that");
const anchors = [
  event(10, 1, {
    subject: pr,
    title: "Restore cursor focus",
    text: "Touches src/modal/esc.ts",
  }),
  event(11, 2, { subject: ticket, title: "Modal keyboard navigation" }),
];
const inputOf = (
  events: readonly LinkInput[],
  trusted = true
): ContextInput => ({
  events: [...events, ...anchors],
  membership: anchors.map(({ subject }) => ({ subject, work })),
  confirmed: trusted ? [{ subject: root.subject, work }] : [],
});

describe("context construction", () => {
  test("uses prior thread and short same-participant burst, not future, other-org, strangers or late replies in the debounced unit", () => {
    const burst = event(1, 4, {});
    const stranger = event(9, 7, { actor: "slack:user:U2" });
    const early = reply(3, 11, "2", "Thanks");
    const late = reply(4, 14, "2", "Reproduced");
    const future = reply(8, 19, "2", "Future edit");
    const otherOrg = {
      ...reply(5, 12, "2", "Different org"),
      organizationId: "other",
    };
    const context = conversationOf(focus, [
      future,
      root,
      early,
      stranger,
      otherOrg,
      burst,
      late,
    ]);
    expect(context.burst).toEqual([burst]);
    expect(context.earlierUnit).toEqual([root, early]);
    expect(context.extracts).toEqual([burst, root, early, late]);
  });

  test("resets both context policies at explicit subject changes", () => {
    const switchPost = reply(5, 14, "2", "Unrelated: billing settings");
    expect(conversationOf(switchPost, [root]).extracts).toEqual([]);
    expect(conversationOf(focus, [root, switchPost]).extracts).toEqual([
      switchPost,
    ]);
  });

  test("adds literal event extracts and aggregate work titles, files and trusted messages", () => {
    const input = inputOf([root]);
    const extractive = shortlist(focus, [root], input, "event-card");
    expect(extractive.source.context[0]?.text).toBe(root.text ?? "");
    expect(extractive.exact[0]?.target).toBe(pr);
    const aggregated = shortlist(focus, [], input, "work-card");
    expect(aggregated.work[0]?.target).toBe(work);
    expect(aggregated.work[0]?.prompt.aggregation).toMatchObject({
      authorParticipated: true,
      recentMessages: [root.text],
    });
    expect(aggregated.work[0]?.prompt.aggregation?.anchors).toContainEqual(
      expect.objectContaining({ subject: pr, files: ["src/modal/esc.ts"] })
    );
  });

  test("counts a trusted subject once and leaves empty history neutral", () => {
    const earlierRevision = { ...root, seq: 1 };
    const laterRevision = event(8, 19, { subject: root.subject });
    const input = inputOf([earlierRevision, root, laterRevision]);
    expect(historyOf(focus, input)(work)).toEqual({
      events: [root],
      author: 1,
      channel: 1,
    });
    const empty = inputOf([root], false);
    expect(shortlist(focus, [], empty, "history").work[0]?.score).toBe(
      shortlist(focus, [], empty, "plain").work[0]?.score
    );
  });
});

const mockJudge =
  (
    calls: Parameters<Judge>[1][],
    continuation: number,
    exactNoul = 0.91
  ): Judge =>
  (_state, questions) => {
    calls.push(questions);
    return Effect.succeed({
      answers: {
        work_0: 0.81,
        exact_0: exactNoul,
        "exact_0_relation/discusses": 0.94,
        inherit_0: continuation,
        inherit_1: continuation,
      },
      costUsd: 0,
      model: "test",
      ms: 0,
      usage: { inputTokens: 0, outputTokens: 0 },
    });
  };

test("checks each inherited edge and abstains on an implicit subject change", async () => {
  const calls: Parameters<Judge>[1][] = [];
  const run = (continuation: number) =>
    Effect.runPromise(
      decideContext(
        "conversation",
        focus,
        inputOf([root]),
        mockJudge(calls, continuation)
      )
    );
  expect(await run(0.25)).toEqual([]);
  expect(calls[1]?.map(({ name }) => name)).toEqual(["inherit_0", "inherit_1"]);
  expect(await run(0.75)).toMatchObject([
    {
      level: "work",
      target: work,
      confidence: 0.75,
      evidence: [
        "context:conversation",
        root.id,
        focus.id,
        "continued-conversation",
      ],
    },
    { level: "exact", target: pr, relation: "discusses", confidence: 0.75 },
  ]);
});

test("a high Choice probability cannot replace the exact companion Noul", async () => {
  const decisions = await Effect.runPromise(
    decideContext(
      "event-card",
      focus,
      inputOf([root]),
      mockJudge([], 0.9, 0.35)
    )
  );
  expect(decisions.map(({ level }) => level)).toEqual(["work"]);
});
