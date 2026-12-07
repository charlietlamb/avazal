import { describe, expect, test } from "bun:test";
import { currentVersions } from "../../src/links/extract/link-event";
import { packed } from "../../src/links/judge/judge-prompt";
import { botLabel } from "../../src/links/judge/store/actor-names";
import { docOf, isJudged, type WorkDoc } from "../../src/links/judge/work-doc";
import { plainText } from "../../src/sources/slack/mapping/text-signals";
import { linkEvent } from "../support/link-events";

const ROOT = "slack:C1:1.0";
const TEAM = "T1";

const slack = (n: number, type: string, text: string, subject = ROOT) =>
  linkEvent(n, {
    subject,
    type,
    text,
    actor: `slack:user:${TEAM}:U${n}`,
    data: { teamId: TEAM },
  });

const names = {
  nameOf: (actor: string | undefined) =>
    ({ [`slack:user:${TEAM}:U1`]: "Ines", [`slack:user:${TEAM}:U7`]: "Dan" })[
      actor ?? ""
    ],
  peopleOf: (actor: string) => [actor],
};

describe("current versions", () => {
  test("an edit replaces the message it edits and a deletion leaves nothing", () => {
    const posted = slack(1, "slack.message.posted", "see ENG-1");
    const reply = slack(2, "slack.message.posted", "on it", "slack:C1:2.0");
    const edited = slack(3, "slack.message.edited", "never mind");
    const deleted = slack(4, "slack.message.deleted", "gone", "slack:C1:2.0");
    expect(currentVersions([posted, reply, edited, deleted])).toEqual([
      reply,
      edited,
    ]);
  });

  test("a pull request edit keeps its earlier merge", () => {
    const pull = "github:acme/app/pull/1";
    const merged = linkEvent(1, {
      subject: pull,
      type: "github.pull_request.merged",
    });
    const edited = linkEvent(2, {
      subject: pull,
      type: "github.pull_request.edited",
    });
    expect(currentVersions([merged, edited])).toEqual([merged, edited]);
  });
});

describe("work doc", () => {
  test("only threads, pull requests, tickets and issues are judged", () => {
    expect(
      [
        ROOT,
        "github:acme/app/pull/7",
        "github:acme/app/issues/8",
        "linear:ENG-12",
        "github:acme/app/commit/abc1234",
        "github:acme/app/check_suite/70",
        "github:acme/app/deployments/9",
        "agent:run-1",
      ].filter(isJudged)
    ).toEqual([
      ROOT,
      "github:acme/app/pull/7",
      "github:acme/app/issues/8",
      "linear:ENG-12",
    ]);
  });

  test("a pull request starts when the provider opened it, not when Ledger first saw it", () => {
    const pull = "github:acme/app/pull/1";
    const pushed = linkEvent(60, {
      subject: pull,
      type: "github.pull_request.pushed",
      data: { createdAt: "2026-12-01T10:05:00Z" },
    });
    expect(docOf(pull, [pushed], names)?.first).toBe(
      Date.parse("2026-12-01T10:05:00Z")
    );
    expect(docOf(pull, [linkEvent(60, { subject: pull })], names)?.first).toBe(
      Date.parse("2026-12-01T11:00:00Z")
    );
  });

  test("a thread reads names, link labels and its current text", () => {
    const doc = docOf(
      ROOT,
      [
        slack(1, "slack.message.posted", "old text"),
        slack(
          2,
          "slack.message.edited",
          "<@U7> *see* <https://linear.app/a/issue/ENG-1|ENG-1> &amp; <#C9|support>"
        ),
      ],
      names
    );
    expect(doc?.lines).toEqual([
      "someone: @Dan see ENG-1 (https://linear.app/a/issue/ENG-1) & #support",
    ]);
    expect(doc?.title).toBe(
      "@Dan see ENG-1 (https://linear.app/a/issue/ENG-1) & #support"
    );
  });

  test("a thread is referred to by its channel name, never its ids", () => {
    const named = (channelName?: string) =>
      docOf(
        ROOT,
        [
          linkEvent(1, {
            subject: ROOT,
            type: "slack.message.posted",
            text: "hi",
            data: { teamId: TEAM, ...(channelName ? { channelName } : {}) },
          }),
        ],
        names
      ) as WorkDoc;
    expect(packed(named("support"), []).state).toMatchObject({
      source: { ref: "#support" },
    });
    expect(packed(named(), []).state).toMatchObject({
      source: { ref: "Slack thread" },
    });
  });

  test("a repeated body shows the action instead of the same text twice", () => {
    const pull = "github:acme/app/pull/1";
    const doc = docOf(
      pull,
      [
        linkEvent(1, {
          subject: pull,
          type: "github.pull_request.opened",
          text: "Fixes ENG-1",
        }),
        linkEvent(2, {
          subject: pull,
          type: "github.pull_request.merged",
          text: "Fixes ENG-1",
          data: { headRef: "eng-1-fix" },
        }),
      ],
      { nameOf: () => "Maya", peopleOf: (actor) => [actor] }
    );
    expect(doc?.lines).toEqual(["Maya: Fixes ENG-1", "Maya: merged"]);
    expect(doc?.branch).toBe("eng-1-fix");
  });
});

describe("bot labels", () => {
  test("bots are labelled once and people are left alone", () => {
    expect(botLabel("github:bot:vercel[bot]", "vercel[bot]")).toBe(
      "vercel[bot]"
    );
    expect(botLabel("slack:bot:B1", "Deploys")).toBe("Deploys (bot)");
    expect(botLabel("linear:app:1", undefined)).toBe("a bot");
    expect(botLabel("slack:user:T1:U1", "Ines")).toBe("Ines");
  });
});

describe("plain slack text", () => {
  test("empty labels fall back to names, broadcasts and urls", () => {
    expect(
      plainText(
        "<@U1|> <!here|> <https://x.test|> <!channel> <#C1>",
        () => "Ines"
      )
    ).toBe("@Ines @here https://x.test @channel");
  });
});
