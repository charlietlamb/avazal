import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import type { LinkInput } from "../../../../src/links/link-input";
import { asOfView } from "../../arena/as-of-view";
import type { JevClient, PriorLink } from "../../arena/contract";
import { type ContextInput, contextInput } from "./context-input";
import { conversationOf } from "./conversation";
import { decideContext } from "./decide-context";
import { historyOf } from "./history";
import context, { variants } from "./index";
import { shortlist } from "./shortlist";
import { summarizeConversation } from "./summarize-conversation";

type Judge = JevClient["decide"];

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
    expect(context.rolling).toEqual([root, early, late]);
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
    const focused = shortlist(focus, [], input, "focused-work-card");
    expect(focused.work[0]?.prompt.corroboration).toMatchObject({
      bestAnchor: pr,
      otherAnchors: [{ subject: ticket }],
      recentMessages: [root.text],
    });
    expect(focused.exact).toEqual(aggregated.exact);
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

test("the summary selects a quote or abstains rather than inventing evidence", async () => {
  const summarize = (p: number, none: number) =>
    Effect.runPromise(
      summarizeConversation(focus, [root], (_state, questions) => {
        expect(questions).toMatchObject([
          { type: "choice", name: "situation" },
        ]);
        return mockJudge([], 0.9)(null, []).pipe(
          Effect.map((result) => ({
            ...result,
            answers: { "situation/excerpt_0": p, "situation/none": none },
          }))
        );
      })
    );
  expect(await summarize(0.88, 0.12)).toEqual([root]);
  expect(await summarize(0.22, 0.78)).toEqual([]);
});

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

test("arena adapter excludes future anchors and admits only dated confirmations", async () => {
  expect(context).toBe(variants.conversation);
  const future = event(8, 19, {
    subject: "github:org/repo/pull/99",
    title: "Esc still does that",
  });
  const view = asOfView([root, focus, future, ...anchors], [], focus);
  const prior: PriorLink = {
    at: root.occurredAt,
    from: root.subject,
    rel: "discusses",
    tier: "confirmed",
    to: pr,
  };
  const withLinks = (...links: PriorLink[]) => ({
    ...view,
    links: () => links,
  });
  expect(
    contextInput(
      withLinks(
        { ...prior, at: future.occurredAt },
        { ...prior, to: future.subject },
        { ...prior, tier: "asserted" }
      )
    ).confirmed
  ).toEqual([]);
  expect(contextInput(withLinks(prior)).confirmed).toHaveLength(1);
  const withWork = {
    ...withLinks(prior),
    workItems: () => [
      { anchor: ticket, subjects: [ticket, future.subject] },
      { anchor: future.subject, subjects: [pr] },
    ],
  };
  expect(contextInput(withWork).membership).toEqual([
    { subject: ticket, work: ticket },
  ]);
  expect(contextInput(withWork).confirmed).toEqual([
    { subject: root.subject, work: pr },
  ]);
  const decide: Judge = (state, questions) => {
    expect(JSON.stringify(state)).not.toContain(future.subject);
    return mockJudge([], 0.9)(state, questions);
  };
  expect(
    await Effect.runPromise(
      variants["event-card"].decide(focus, view, { model: "test", decide })
    )
  ).toHaveLength(2);
});
