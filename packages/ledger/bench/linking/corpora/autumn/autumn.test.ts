import { describe, expect, test } from "bun:test";
import { toExternalId } from "@avazal/schema/chat/ids";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { EventInput } from "../../../../src/event";
import { corpusOf } from "./corpus";
import { encodeLine } from "./row";
import { type SourceMessage, toRows } from "./rows";
import { makeScrubber } from "./scrub";
import { summarize } from "./stats";

const PSEUDONYM = /^person-[0-9a-f]{8}$/u;
const CORPUS_NAME = /^autumn-[0-9a-f]{12}$/u;

const scrubber = () =>
  makeScrubber({
    salt: "fixture-salt",
    people: [
      { id: "U1", names: ["Dana Whitfield", "dana"] },
      { id: "U2", names: ["Rob Ortiz", null] },
    ],
    companies: ["Autumn", "Globex Corp", "globex.io", "Avazal Inc", null],
  });

const section = (...inlines: Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});
const text = (value: string) => section({ _tag: "Text", text: value });

const message = (
  externalId: string,
  content: RichText,
  overrides: Partial<SourceMessage> = {}
): SourceMessage => ({
  conversationId: "C-conv",
  externalId,
  threadRootId: null,
  authorExternalId: "U1",
  appExternalId: null,
  content,
  ...overrides,
});

describe("scrub", () => {
  test("pseudonyms are stable per salt and differ across salts", () => {
    const { pseudonymOf } = scrubber();
    expect(pseudonymOf("U1")).toBe(scrubber().pseudonymOf("U1"));
    expect(pseudonymOf("U1")).not.toBe(pseudonymOf("U2"));
    expect(pseudonymOf("U1")).not.toBe(
      makeScrubber({ salt: "other", people: [], companies: [] }).pseudonymOf(
        "U1"
      )
    );
    expect(pseudonymOf("U1")).toMatch(PSEUDONYM);
  });

  test("redacts names, companies, emails, phones, secrets and permalinks", () => {
    const { scrub, pseudonymOf, redactions } = scrubber();
    const scrubbed = scrub(
      [
        "Dana Whitfield and rob asked Globex Corp (globex.io) about it.",
        "mail dana@globex.io or call +44 20 7946 0958",
        "token xoxb-1234567890-abcdefghijkl",
        "see https://autumn.slack.com/archives/C1/p1733356800123456",
        "Autumn and Avazal stay; PR #42 and ENG-12 stay",
      ].join("\n")
    );
    for (const leaked of [
      "Dana",
      "Whitfield",
      "rob",
      "Globex",
      "globex.io",
      "@globex",
      "7946",
      "xoxb",
      "slack.com",
    ]) {
      expect(scrubbed).not.toContain(leaked);
    }
    expect(scrubbed).toContain(`${pseudonymOf("U1")} and ${pseudonymOf("U2")}`);
    expect(scrubbed).toContain("[company] ([company])");
    expect(scrubbed).toContain("[email]");
    expect(scrubbed).toContain("[phone]");
    expect(scrubbed).toContain("[redacted]");
    expect(scrubbed).toContain("[slack-link]");
    expect(scrubbed).toContain(
      "Autumn and Avazal stay; PR #42 and ENG-12 stay"
    );
    expect(redactions()).toBeGreaterThanOrEqual(8);
  });

  test("leaves dates, versions and Slack timestamps alone", () => {
    const { scrub } = scrubber();
    const kept = "shipped 2026-12-05, v1.2.3 at 1733356800.123456";
    expect(scrub(kept)).toBe(kept);
  });
});

describe("rows", () => {
  const channels = new Map([["C-conv", "eng"]]);
  const scrubbing = scrubber();
  const rows = toRows(
    [
      message(
        "1733356800.000100",
        section(
          { _tag: "MemberMention", memberId: toExternalId("U2") },
          { _tag: "Text", text: " can you check " },
          {
            _tag: "Link",
            url: "https://github.com/useautumn/autumn/pull/7",
            text: "the fix",
          }
        )
      ),
      message("1733356860.000200", text("on it, Dana"), {
        authorExternalId: "U2",
        threadRootId: "1733356800.000100",
      }),
      message("1733356900.000300", text("   ")),
      message("1733356960.000400", text("orphan"), { authorExternalId: null }),
    ],
    channels,
    scrubbing
  );

  test("mentions and authors use pseudonyms, links keep their URL", () => {
    expect(rows).toEqual([
      {
        ts: "1733356800.000100",
        thread_ts: null,
        channel: "eng",
        author: scrubbing.pseudonymOf("U1"),
        text: `@${scrubbing.pseudonymOf("U2")} can you check the fix (https://github.com/useautumn/autumn/pull/7)`,
      },
      {
        ts: "1733356860.000200",
        thread_ts: "1733356800.000100",
        channel: "eng",
        author: scrubbing.pseudonymOf("U2"),
        text: `on it, ${scrubbing.pseudonymOf("U1")}`,
      },
    ]);
  });

  test("summary counts channels, depth, ids and lengths", () => {
    const summary = summarize(rows);
    expect(summary.messages).toBe(2);
    expect(summary.perChannel).toEqual({ eng: 2 });
    expect(summary.threadDepth).toEqual({ "1": 1 });
    expect(summary.idRate).toBe(0.5);
    expect(summary.length.max).toBe(rows[0]?.text.length);
  });

  test("the loader turns rows into decodable Slack events grouped by thread", () => {
    const corpus = corpusOf(rows.map((row) => `${encodeLine(row)}\n`).join(""));
    const decode = Schema.decodeUnknownSync(EventInput);
    expect(corpus.name).toMatch(CORPUS_NAME);
    expect(corpus.events.map(({ input }) => input.type)).toEqual([
      "slack.message.posted",
      "slack.message.replied",
    ]);
    for (const { input } of corpus.events) {
      expect(() => decode(input)).not.toThrow();
    }
    expect(corpus.workItems).toHaveLength(1);
    expect(corpus.workItems[0]?.events).toHaveLength(2);
    expect(corpus.people).toHaveLength(2);
  });
});
