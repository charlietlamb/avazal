import { describe, expect, test } from "bun:test";
import { LedgerGithubWhen } from "@avazal/triggers/schema/github-when";
import { Option, Schema } from "effect";
import { LedgerSlackWhen } from "../../src/schema/trigger";
import { typesOf, unsupported } from "../../src/triggers/catalogue";
import {
  decide,
  type Facts,
  sourcesOf,
  type Ticket,
} from "../../src/triggers/decide";

const only = <A>(...values: [A, ...A[]]) => ({ _tag: "Only", values }) as const;
const ANY = { _tag: "Any" } as const;

const source = (patch: object = {}) =>
  Schema.decodeUnknownSync(LedgerGithubWhen)({
    _tag: "Github",
    deployments: only("production"),
    chain: { linearLabels: only("customer issue") },
    repositories: ANY,
    branches: ANY,
    ...patch,
  });

const ENABLED = new Date("2026-12-01T00:00:00Z");
const AFTER = new Date("2026-12-02T00:00:00Z");

const ticket = (key: string, ...labels: string[]): Ticket => ({
  key,
  title: `Fix ${key}`,
  labels,
});

const facts = (patch: Partial<Facts> = {}): Facts => ({
  type: "github.deployment.success",
  occurredAt: AFTER,
  repositoryId: "42" as Facts["repositoryId"],
  branch: "main",
  tickets: [ticket("ENG-1", "Customer Issue "), ticket("ENG-2", "bug")],
  ...patch,
});

const decided = (when: object, patch: Partial<Facts> = {}) =>
  Option.map(
    decide({ enabledAt: ENABLED, source: source(when) }, facts(patch)),
    ({ cause, tickets }) => [cause, tickets.map(({ key }) => key)]
  );

describe("decide", () => {
  test.each([
    [
      "a labelled chain's production deploy",
      {},
      {},
      ["deployments.production", ["ENG-1"]],
    ],
    ["a preview deploy", {}, { type: "github.preview.success" }, undefined],
    [
      "a preview pick on a preview deploy",
      { deployments: only("preview") },
      { type: "github.preview.success" },
      ["deployments.preview", ["ENG-1"]],
    ],
    [
      "no labelled ticket",
      {},
      { tickets: [ticket("ENG-2", "bug")] },
      undefined,
    ],
    ["no tickets at all", {}, { tickets: [] }, undefined],
    [
      "a deploy before the trigger was enabled",
      {},
      { occurredAt: new Date("2026-11-30T00:00:00Z") },
      undefined,
    ],
    [
      "any label",
      { chain: { linearLabels: ANY } },
      {},
      ["deployments.production", ["ENG-1", "ENG-2"]],
    ],
    [
      "no chain condition",
      { chain: undefined },
      { tickets: [] },
      ["deployments.production", []],
    ],
    [
      "the picked repository",
      { repositories: only("42") },
      {},
      ["deployments.production", ["ENG-1"]],
    ],
    ["another repository", { repositories: only("7") }, {}, undefined],
    [
      "a deploy with no repository id and a repository filter",
      { repositories: only("42") },
      { repositoryId: undefined },
      undefined,
    ],
    ["another branch", { branches: only("release") }, {}, undefined],
    [
      "an unrelated event type",
      {},
      { type: "github.pull_request.merged" },
      undefined,
    ],
  ])("%s", (_, when, patch, expected) => {
    expect(Option.getOrUndefined(decided(when, patch))).toEqual(expected);
  });
});

describe("catalogue", () => {
  test.each([
    [{}, ["github.deployment.success"]],
    [
      { deployments: ANY },
      ["github.deployment.success", "github.preview.success"],
    ],
    [
      { deployments: undefined, pullRequests: only("merged") },
      ["github.pull_request.merged"],
    ],
    [{ deployments: undefined, issues: only("opened") }, []],
  ])("%j matches %j", (when, types) => {
    expect(typesOf(source(when))).toEqual(types);
  });

  test.each([
    [{}, []],
    [
      { deployments: ANY, repositories: only("42"), branches: only("main") },
      [],
    ],
    [{ pullRequests: only("merged") }, []],
    [{ issues: ANY }, ["Issue events aren't available in the Ledger yet."]],
    [{ bots: true }, ["Deployed to production can't filter on bot senders."]],
  ])("%j is refused with %j", (when, problems) => {
    expect(unsupported(source(when))).toEqual(problems);
  });
});

describe("Slack trigger matching", () => {
  test.each([
    [[], "C123", false],
    [[], "C999", false],
    [["C123", "C456"], "C123", true],
    [["C123", "C456"], "C456", true],
    [["C123", "C456"], "C999", false],
  ] as const)("channel selection %j on %s matches: %s", (channels, channelId, matches) => {
    const source = Schema.decodeUnknownSync(LedgerSlackWhen)({
      _tag: "Message",
      events: ANY,
      conditions:
        channels.length === 0
          ? []
          : [{ fieldId: "where", op: { _tag: "Is", values: channels } }],
    });
    const message = facts({
      type: "slack.message.posted",
      slack: { channelId, bot: false, reply: false },
    });
    expect(Option.isSome(decide({ enabledAt: ENABLED, source }, message))).toBe(
      matches
    );
  });

  test.each([
    [
      "no channel picked listens in the channels the note names",
      [],
      "C1",
      true,
    ],
    ["…and nowhere else", [], "C2", false],
    ["a picked channel wins over the note's channels", ["C2"], "C2", true],
    ["…so a channel named only as context isn't heard", ["C2"], "C1", false],
  ] as const)("%s", (_, picked, channelId, matches) => {
    const [heard] = sourcesOf({
      refs: [{ kind: "channel", id: "C1", label: "shipped", start: 0, end: 8 }],
      when: {
        sources: [
          Schema.decodeUnknownSync(LedgerSlackWhen)({
            _tag: "Message",
            events: ANY,
            conditions:
              picked.length === 0
                ? []
                : [{ fieldId: "where", op: { _tag: "Is", values: picked } }],
          }),
        ],
      },
    });
    const message = facts({
      type: "slack.message.posted",
      slack: { channelId, bot: false, reply: false },
    });
    expect(
      heard !== undefined &&
        Option.isSome(decide({ enabledAt: ENABLED, source: heard }, message))
    ).toBe(matches);
  });

  test("round-trips the saved single-channel shape without rewriting it", () => {
    const legacy = {
      _tag: "Message",
      events: { _tag: "Only", values: ["message"] },
      conditions: [{ fieldId: "where", op: { _tag: "Is", values: ["C123"] } }],
      bots: false,
    } as const;
    expect(
      Schema.encodeSync(LedgerSlackWhen)(
        Schema.decodeUnknownSync(LedgerSlackWhen)(legacy)
      )
    ).toEqual(legacy);
  });

  test.each([
    ["message", undefined],
    ["reply", false],
  ] as const)("a legacy %s selection matches both third-party posts and replies", (event, bots) => {
    const slackSource = Schema.decodeUnknownSync(LedgerSlackWhen)({
      _tag: "Message",
      events: only(event),
      conditions: [{ fieldId: "where", op: { _tag: "Is", values: ["C123"] } }],
      bots,
    });
    const armed = { enabledAt: ENABLED, source: slackSource };
    const post = facts({
      type: "slack.message.posted",
      slack: { channelId: "C123", bot: true, reply: false },
    });
    expect(Option.getOrUndefined(decide(armed, post))?.cause).toBe(
      "messages.message"
    );
    expect(
      Option.getOrUndefined(
        decide(armed, {
          ...post,
          slack: { channelId: "C123", bot: true, reply: true },
        })
      )?.cause
    ).toBe("messages.reply");
    expect(
      Option.isNone(
        decide(armed, {
          ...post,
          slack: { channelId: "C456", bot: true, reply: false },
        })
      )
    ).toBe(true);
  });
});
