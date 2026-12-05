import { describe, expect, test } from "bun:test";
import { toExternalId } from "@avazal/schema/chat/ids";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { EventInput } from "../../../../src/event";
import { refuseLiveJudge } from "../../corpora";
import { readOnlyUrl } from "./connection";
import { corpusOf } from "./corpus";
import { type ExportRow, encodeLine } from "./row";
import { type SourceMessage, toRows } from "./rows";
import { makeScrubber } from "./scrub";
import { summarize } from "./stats";
import { verifyExport } from "./verify";

const PSEUDONYM = /^person-[0-9a-f]{8}$/u;
const CHANNEL = /^channel-[0-9a-f]{8}$/u;
const CORPUS_NAME = /^autumn-[0-9a-f]{12}$/u;
const DAY = 24 * 60 * 60;

const scrubber = (salt = "fixture-salt") =>
  makeScrubber({
    salt,
    people: [
      { id: "U01DANA0001", kind: "person", names: ["Dana Whitfield", "dana"] },
      { id: "U01ROB00002", kind: "person", names: ["Rob Ortiz", null] },
      {
        id: "U01TOM00003",
        kind: "person",
        names: ["Tom Reyes", "Tom | Autumn"],
      },
      { id: "U01WILL0004", kind: "person", names: ["Will Park", null] },
      { id: "U01JO000005", kind: "person", names: ["Jo", null] },
      { id: "B01GITHUB06", kind: "bot", names: ["GitHub", "github"] },
      { id: "B01LINEAR07", kind: "app", names: ["Linear", null] },
    ],
    companies: ["Autumn", "Acme Inc", "globex.io", "Avazal Inc", null],
    channels: [
      { id: "C01ENG00001", name: "eng", shared: false },
      { id: "C01CUST0002", name: "cust-initech", shared: false },
    ],
  });

const clean = (text: string) => {
  const s = scrubber();
  const out = s.scrub(text);
  expect(s.leaksIn(out)).toEqual([]);
  return out;
};

const section = (...inlines: Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});
const text = (value: string) => section({ _tag: "Text", text: value });

const message = (
  externalId: string,
  content: RichText,
  overrides: Partial<SourceMessage> = {}
): SourceMessage => ({
  conversationId: "conv-eng",
  externalId,
  threadRootId: null,
  authorExternalId: "U01DANA0001",
  appExternalId: null,
  content,
  ...overrides,
});

describe("pseudonyms", () => {
  test("are stable per salt and differ across salts", () => {
    const { pseudonymOf, channelOf } = scrubber();
    expect(pseudonymOf("U1")).toBe(scrubber().pseudonymOf("U1"));
    expect(pseudonymOf("U1")).not.toBe(pseudonymOf("U2"));
    expect(pseudonymOf("U1")).not.toBe(scrubber("other").pseudonymOf("U1"));
    expect(pseudonymOf("U1")).toMatch(PSEUDONYM);
    expect(channelOf("C1")).toMatch(CHANNEL);
  });

  test("an empty salt is refused", () => {
    expect(() => scrubber(" ")).toThrow("salt");
  });
});

describe("scrub", () => {
  test("bot and app names never rewrite GitHub or Linear URLs", () => {
    const out = clean(
      "GitHub bot: https://github.com/useautumn/autumn/pull/7 and https://linear.app/autumn/issue/ENG-12/dana-fixes-billing on github and Linear"
    );
    expect(out).toContain("https://github.com/useautumn/autumn/pull/7");
    expect(out).toContain("https://linear.app/autumn/issue/ENG-12 ");
    expect(out).not.toContain("dana");
    expect(out).toContain("on github and Linear");
    expect(summarize([row(out)]).idRate).toBe(1);
  });

  test("display names split on separators and keep Autumn", () => {
    const { pseudonymOf } = scrubber();
    const out = clean("Tom said Autumn ships today");
    expect(out).toBe(`${pseudonymOf("U01TOM00003")} said Autumn ships today`);
  });

  test("common-word names only match as names", () => {
    const { pseudonymOf } = scrubber();
    expect(clean("Will you check? I will. thanks Will")).toBe(
      `Will you check? I will. thanks ${pseudonymOf("U01WILL0004")}`
    );
    expect(clean("ask Will Park")).toBe(`ask ${pseudonymOf("U01WILL0004")}`);
  });

  test("short names match only capitalised mid-sentence", () => {
    const { pseudonymOf } = scrubber();
    expect(clean("ask Jo, jo-jo stays")).toBe(
      `ask ${pseudonymOf("U01JO000005")}, jo-jo stays`
    );
  });

  test("company tokens, domains and customer channel names are redacted", () => {
    const { channelOf } = scrubber();
    const out = clean(
      "Acme Inc and acme renewals; globex.io and Globex; see #cust-initech about Initech; #eng stays named by id"
    );
    for (const leaked of [
      "Acme",
      "acme",
      "globex",
      "Globex",
      "initech",
      "Initech",
      "#eng",
    ]) {
      expect(out).not.toContain(leaked);
    }
    expect(out).toContain(`#${channelOf("C01CUST0002")}`);
    expect(out).toContain(`#${channelOf("C01ENG00001")}`);
  });

  test("ids inside code identifiers survive name rules", () => {
    const { pseudonymOf } = scrubber();
    expect(clean("branch dana/ENG-123-fix for #42")).toBe(
      `branch ${pseudonymOf("U01DANA0001")}/ENG-123-fix for #42`
    );
  });

  test("non-member handles and greeted names are redacted", () => {
    expect(clean("Hi Priya, can @sam.k look? @here")).toBe(
      "Hi [person], can @[person] look? @here"
    );
  });

  test("secrets, Slack ids and non-GitHub/Linear URLs are redacted", () => {
    const { pseudonymOf } = scrubber();
    const out = clean(
      [
        "key sk_live_51HxAbCdEfGhIjKl and rk_test_abcdefgh12",
        "jwt eyJhbGciOi.eyJzdWIiOiIx.SflKxwRJSMeKKF2QT4",
        "password: hunter2 and api_key=abc123",
        "short key Ab3dEf7hIj9kLm1nOp2q in code",
        "ping <@U01ROB00002> and U01DANA0001 in <#C09OTHER01|secret-plans>",
        "file https://files.slack.com/files-pri/T1/x.png and https://slack-files.com/T1-F1-abc",
        "stripe https://dashboard.stripe.com/customers/cus_N2x8Kq9 and cus_Q7rT2mPz9x",
        "mail dana@globex.io or call +44 20 7946 0958",
      ].join("\n")
    );
    for (const leaked of [
      "sk_live",
      "rk_test",
      "eyJ",
      "hunter2",
      "abc123",
      "Ab3dEf7",
      "U01ROB00002",
      "U01DANA0001",
      "C09OTHER01",
      "secret-plans",
      "slack.com",
      "slack-files",
      "stripe.com",
      "cus_",
      "globex",
      "7946",
    ]) {
      expect(out).not.toContain(leaked);
    }
    expect(out).toContain(`@${pseudonymOf("U01ROB00002")}`);
    expect(out).toContain("#[channel]");
    expect(out).toContain("[slack-link]");
    expect(out).toContain("[url]");
    expect(out).toContain("[stripe-id]");
  });

  test("leaves dates, versions and Slack timestamps alone", () => {
    const kept = "shipped 2026-12-05, v1.2.3 at 1733356800.123456";
    expect(clean(kept)).toBe(kept);
  });
});

const row = (value: string, overrides: Partial<ExportRow> = {}): ExportRow => ({
  ts: "1733356800.000100",
  thread_ts: null,
  channel: scrubber().channelOf("C01ENG00001"),
  author: scrubber().pseudonymOf("U01DANA0001"),
  text: value,
  ...overrides,
});

const jsonl = (rows: readonly ExportRow[]) =>
  rows.map((each) => `${encodeLine(each)}\n`).join("");

describe("verify", () => {
  test("passes scrubbed rows and names each leak category", () => {
    const s = scrubber();
    expect(verifyExport(jsonl([row(s.scrub("Dana met Acme"))]), s)).toEqual({});
    expect(
      verifyExport(
        jsonl([
          row("Dana met Acme at dana@globex.io, see https://stripe.com/x"),
          row("ok", { author: "Dana", channel: "eng", ts: "x" }),
        ]),
        s
      )
    ).toEqual({
      name: 1,
      company: 1,
      "email-or-token": 1,
      "unresolved-person": 1,
      url: 1,
      author: 1,
      channel: 1,
      ts: 1,
    });
  });
});

describe("rows", () => {
  const scrubbing = scrubber();
  const channels = new Map([["conv-eng", scrubbing.channelOf("C01ENG00001")]]);
  const rows = toRows(
    [
      message(
        "1733356800.000100",
        section(
          { _tag: "MemberMention", memberId: toExternalId("U01ROB00002") },
          { _tag: "Text", text: " can you check " },
          {
            _tag: "Link",
            url: "https://github.com/useautumn/autumn/pull/7",
            text: "the fix",
          }
        )
      ),
      message("1733356860.000200", text("on it, Dana"), {
        authorExternalId: "U01ROB00002",
        threadRootId: "1733356800.000100",
      }),
      message("1733356900.000300", text("   ")),
      message("1733356960.000400", text("orphan"), { authorExternalId: null }),
      message("not-a-ts", text("odd id")),
      message("1733356970.000500", text("elsewhere"), {
        conversationId: "conv-unselected",
      }),
    ],
    channels,
    scrubbing
  );

  test("authors, mentions and channels are pseudonymous; links keep their URL", () => {
    expect(rows).toEqual([
      {
        ts: "1733356800.000100",
        thread_ts: null,
        channel: scrubbing.channelOf("C01ENG00001"),
        author: scrubbing.pseudonymOf("U01DANA0001"),
        text: `@${scrubbing.pseudonymOf("U01ROB00002")} can you check the fix (https://github.com/useautumn/autumn/pull/7)`,
      },
      {
        ts: "1733356860.000200",
        thread_ts: "1733356800.000100",
        channel: scrubbing.channelOf("C01ENG00001"),
        author: scrubbing.pseudonymOf("U01ROB00002"),
        text: `on it, ${scrubbing.pseudonymOf("U01DANA0001")}`,
      },
    ]);
    expect(verifyExport(jsonl(rows), scrubbing)).toEqual({});
  });

  test("summary is keyed by pseudonymous channel ids", () => {
    const summary = summarize(rows);
    expect(summary.messages).toBe(2);
    expect(summary.perChannel).toEqual({
      [scrubbing.channelOf("C01ENG00001")]: 2,
    });
    expect(summary.threadDepth).toEqual({ "1": 1 });
    expect(summary.idRate).toBe(0.5);
  });
});

describe("loader", () => {
  const at = (seconds: number) => `${1_733_356_800 + seconds}.000100`;
  const thread = (channel: string, start: number, replies: number[]) => [
    row("root", { channel, ts: at(start) }),
    ...replies.map((reply) =>
      row("reply", { channel, ts: at(reply), thread_ts: at(start) })
    ),
  ];

  test("events decode, keys are channel-qualified and odd lines are skipped", () => {
    const corpus = corpusOf(
      `${jsonl([
        ...thread("channel-aaaaaaaa", 0, [60]),
        ...thread("channel-bbbbbbbb", 0, []),
        row("odd", { ts: "not-a-ts" }),
        ...thread("channel-aaaaaaaa", 30 * DAY, []),
      ])}{"broken"\n`
    );
    const decode = Schema.decodeUnknownSync(EventInput);
    expect(corpus.name).toMatch(CORPUS_NAME);
    for (const { input } of corpus.events) {
      expect(() => decode(input)).not.toThrow();
    }
    const keys = corpus.events.map(({ input }) => input.idempotencyKey);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain(`slack-channel-aaaaaaaa-${at(0)}`);
    expect(keys).toContain(`slack-channel-bbbbbbbb-${at(0)}`);
  });

  test("dev threads end a buffer before the cut and straddling threads are dropped", () => {
    const corpus = corpusOf(
      jsonl([
        ...thread("channel-aaaaaaaa", 0, [DAY]),
        ...thread("channel-aaaaaaaa", 10 * DAY, [25 * DAY]),
        ...thread("channel-aaaaaaaa", 20 * DAY, []),
        ...thread("channel-aaaaaaaa", 30 * DAY, []),
      ])
    );
    expect(
      corpus.workItems.map(({ split, events }) => [split, events.length])
    ).toEqual([
      ["dev", 2],
      ["test", 1],
      ["test", 1],
    ]);
    expect(corpus.events).toHaveLength(4);
  });
});

describe("accuracy guard", () => {
  test("the private corpus refuses a live judge unless this export is opted in", () => {
    expect(() => refuseLiveJudge("autumn", "fake")).not.toThrow();
    expect(() => refuseLiveJudge("avazal", "jev")).not.toThrow();
    expect(() => refuseLiveJudge("autumn", "jev", undefined, "")).toThrow(
      "private corpus"
    );
    expect(() =>
      refuseLiveJudge(
        "autumn",
        "jev",
        "autumn-aaaaaaaaaaaa",
        "autumn-bbbbbbbbbbbb"
      )
    ).toThrow("private corpus");
    expect(() =>
      refuseLiveJudge(
        "autumn",
        "jev",
        "autumn-aaaaaaaaaaaa",
        "autumn-aaaaaaaaaaaa"
      )
    ).not.toThrow();
  });
});

describe("connection", () => {
  test("forces read-only sessions and keeps other parameters", () => {
    const url = new URL(
      readOnlyUrl("postgres://reader:pw@db.example:5432/app?sslmode=require")
    );
    expect(url.searchParams.get("options")).toBe(
      "-c default_transaction_read_only=on"
    );
    expect(url.searchParams.get("sslmode")).toBe("require");
  });
});
