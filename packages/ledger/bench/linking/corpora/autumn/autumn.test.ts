import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toExternalId } from "@avazal/schema/chat/ids";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { Schema } from "effect";
import { EventInput } from "../../../../src/event";
import { refuseLiveJudge, runOutputs } from "../../corpora";
import {
  appendPrivate,
  UnsafePrivatePath,
  writePrivate,
} from "../../private-files";
import { readOnlyUrl } from "./connection";
import { corpusOf } from "./corpus";
import { retime } from "./retime";
import { residualCandidates } from "./review";
import { type ExportRow, encodeLine } from "./row";
import { type SourceMessage, toRows } from "./rows";
import { makeScrubber, type Person } from "./scrub";
import { summarize } from "./stats";
import {
  makeReleaseCheck,
  releasable,
  type Sensitive,
  verifyExport,
} from "./verify";

const PSEUDONYM = /^person-[0-9a-f]{8}$/u;
const CHANNEL = /^channel-[0-9a-f]{8}$/u;
const CORPUS_NAME = /^autumn-[0-9a-f]{12}$/u;
const KEPT_GITHUB =
  /https:\/\/github\.com\/org-[0-9a-f]{8}\/repo-[0-9a-f]{8}\/pull\/7/u;
const KEPT_LINEAR = /https:\/\/linear\.app\/ws-[0-9a-f]{8}\/issue\/ENG-12 /u;
const DAY = 24 * 60 * 60;
const ASSIGNMENT = /[=:]/u;

const PEOPLE: readonly Person[] = [
  { id: "U01DANA0001", kind: "person", names: ["Dana Whitfield", "dana"] },
  { id: "U01ROB00002", kind: "person", names: ["Rob Ortiz", null] },
  { id: "U01TOM00003", kind: "person", names: ["Tom Reyes", "Tom | Autumn"] },
  { id: "U01WILL0004", kind: "person", names: ["Will Park", null] },
  { id: "U01JO000005", kind: "person", names: ["Jo", null] },
  { id: "B01GITHUB06", kind: "bot", names: ["GitHub", "github"] },
  { id: "B01LINEAR07", kind: "app", names: ["Linear", null] },
];
const COMPANIES = ["Autumn", "Acme Inc", "globex.io", "Avazal Inc", null];
const CHANNELS = [
  { id: "C01ENG00001", name: "eng", shared: false },
  { id: "C01CUST0002", name: "cust-initech", shared: false },
  { id: "C01BILL0003", name: "billing-alerts", shared: false },
];

const sensitive: Sensitive = {
  channels: CHANNELS.map(({ name }) => name),
  people: PEOPLE.filter(({ kind }) => kind === "person").flatMap(
    ({ names }) => names
  ),
  places: COMPANIES,
  stamps: new Set(["1733356800.000100"]),
};
const releaseCheck = makeReleaseCheck(sensitive);

const scrubber = (salt = "fixture-salt", people = PEOPLE) =>
  makeScrubber({ salt, people, companies: COMPANIES, channels: CHANNELS });

const clean = (text: string) => {
  const out = scrubber().scrub(text);
  expect(releaseCheck(out)).toEqual([]);
  return out;
};

const scrubbed = (text: string, leaked: readonly string[]) => {
  const out = scrubber().scrub(text);
  for (const each of leaked) {
    expect(out).not.toContain(each);
  }
  return out;
};

const expectGone = (text: string, leaked: readonly string[]) => {
  const out = clean(text);
  for (const each of leaked) {
    expect(out).not.toContain(each);
  }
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

const row = (value: string, overrides: Partial<ExportRow> = {}): ExportRow => ({
  ts: "1600000000.000001",
  thread_ts: null,
  channel: scrubber().channelOf("C01ENG00001"),
  author: scrubber().pseudonymOf("U01DANA0001"),
  text: value,
  ...overrides,
});

const jsonl = (rows: readonly ExportRow[]) =>
  rows.map((each) => `${encodeLine(each)}\n`).join("");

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

describe("audit probes", () => {
  test("an unformatted phone number", () => {
    expect(expectGone("Call 4155550123", ["4155550123"])).toBe("Call [number]");
  });

  test("a selected ordinary channel's name in free text", () => {
    const { channelOf } = scrubber();
    expect(expectGone("the billing-alerts channel is noisy", ["billing"])).toBe(
      `the ${channelOf("C01BILL0003")} channel is noisy`
    );
  });

  test("the tail of a quoted multi-word passphrase", () => {
    expectGone('the passphrase is "correct horse battery staple"', [
      "correct",
      "horse",
      "battery",
      "staple",
    ]);
  });

  test("a slash-prefixed raw Slack channel id", () => {
    const { channelOf } = scrubber();
    expect(expectGone("post in /C0123ABCD9 or /C01ENG00001", ["C0"])).toBe(
      `post in /[slack-id] or /${channelOf("C01ENG00001")}`
    );
  });

  test("the suffix of a quoted credential", () => {
    expectGone(`staging creds: "admin:it's-a-s3cret tail end"`, [
      "admin",
      "s3cret",
      "tail",
    ]);
    expectGone("the token 'don't share me' rotates", ["share"]);
  });
});

describe("Fable probes", () => {
  const AWS_KEY = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";

  for (const [probe, leaked] of [
    ["DB_PASSWORD=hunter2hunter", "hunter2"],
    ["DATABASE_PASSWORD: hunter2", "hunter2"],
    [`AWS_SECRET_ACCESS_KEY=${AWS_KEY}`, "wJalr"],
    ["STRIPE_WEBHOOK_SECRET=whsec_abcdefgh", "whsec"],
    ["MY_API_KEY=abcd1234", "abcd1234"],
    ["GITHUB_TOKEN=abc123", "abc123"],
    ["JWT_SECRET=abc123", "abc123"],
  ] as const) {
    test(`prefixed secret variable: ${probe.split(ASSIGNMENT)[0]}`, () => {
      expect(expectGone(probe, [leaked])).toContain("[redacted]");
    });
  }

  test("JSON, YAML and quoted secret assignments", () => {
    const out = scrubbed(
      '{"db_password": "two words", "apiToken":"x9"}\nsecret_key: plain value',
      ["two", "words", "x9", "plain"]
    );
    expect(releaseCheck(out)).toContain("secret-context");
  });
});

describe("Sol probes, third round", () => {
  test("credentials in JSON with escaped quotes", () => {
    const probe = String.raw`{\"password\": \"hunter two tail\", \"user\": \"x\"}`;
    expect(releaseCheck(probe)).toContain("secret-context");
    scrubbed(probe, ["hunter", "tail"]);
    scrubbed(String.raw`{"db_pass\u0077ord": "uni tail"}`, ["uni", "tail"]);
  });

  test("multi-line quoted credentials", () => {
    const probe = 'the password is "first line\nsecond tail" ok';
    expect(releaseCheck(probe)).toContain("secret-context");
    expectGone(probe, ["first", "second", "tail"]);
    expectGone("token: `abc\ndef tail`", ["abc", "def", "tail"]);
  });

  test("channel names with mixed or repeated separators", () => {
    for (const probe of [
      "billing--alerts",
      "billing_-_alerts",
      "BILLING . ALERTS",
      "billing/alerts",
      "billingalerts",
      "#billing__alerts",
    ]) {
      expect(releaseCheck(`see ${probe} now`)).toContain("channel-name");
      expectGone(`see ${probe} now`, ["illing", "ILLING"]);
    }
  });

  test("phone numbers in full-width or other-script digits", () => {
    for (const probe of ["Call ４１５５５５０１２３", "Call ٤١٥٥٥٥٠١٢٣"]) {
      expect(releaseCheck(probe)).toContain("number");
      expectGone(probe, ["４１５", "٤١٥", "415"]);
    }
  });

  test("IPv6 addresses", () => {
    for (const probe of [
      "2001:0db8:85a3:0000:0000:8a2e:0370:7334",
      "2001:db8::8a2e:370:7334",
      "fe80::1ff:fe23:4567:890a",
    ]) {
      expect(releaseCheck(`host ${probe} down`)).toContain("ip");
      expectGone(`host ${probe} down`, ["2001", "fe80", "7334", "890a"]);
    }
    expect(clean("meet at 10:30, deploy at 12:30:45")).toContain("12:30:45");
  });
});

describe("release check fails closed", () => {
  test("credential-shaped text it cannot classify", () => {
    for (const probe of [
      "the token is “correct horse battery”",
      "passphrase was rotated, now x9y8z7w6",
      "api key -> 'blue fish'",
      "auth=whatever",
      "secret:abc",
    ]) {
      expect(releaseCheck(probe)).toContain("secret-context");
    }
  });

  test("contact-shaped handles", () => {
    expect(releaseCheck("ask @dwhit about it")).toContain("handle");
    expect(releaseCheck("@here and @channel and @[group]")).toEqual([]);
  });

  test("ordinary prose about tokens and authors stays", () => {
    for (const probe of [
      "the token refresh bug is back",
      "don't rotate the secret yet",
      "the author fixed it",
    ]) {
      expect(releaseCheck(probe)).toEqual([]);
    }
  });
});

describe("scrub classes", () => {
  test("lowercase, hex and UUID tokens", () => {
    expectGone(
      "lin_api_abcdefgh12345678 and 0123456789abcdef01234567 and 0123456789abcdef0123456789abcdef01234567 and 3f2b8c1e-0d4a-4c8e-9b7a-2e5f6a1b9c0d",
      ["lin_api", "0123456789", "3f2b8c1e"]
    );
  });

  test("Authorization headers", () => {
    expectGone("Authorization: Basic dXNlcjpwYXNz and Bearer abc123", [
      "dXNlcjpwYXNz",
      "abc123",
    ]);
  });

  test("connection strings and URL userinfo", () => {
    expect(
      expectGone("postgresql://app:s3cretpw@db.internal:5432/main", [
        "s3cret",
        "app:",
        "internal",
      ])
    ).toBe("[url]");
  });

  test("card numbers and IP addresses", () => {
    expectGone("card 4242 4242 4242 4242 from 10.0.0.12 and 192.168.1.1", [
      "4242",
      "10.0",
      "192",
    ]);
  });

  test("bare domains and scheme-less webhook paths", () => {
    expectGone("see acme-corp.com and hooks.slack.com/services/T00/B00/XyZ", [
      "acme-corp",
      "hooks.slack",
      "services",
    ]);
  });

  test("sentence-start common first names", () => {
    const people: Person[] = [
      { id: "U01JACK0009", kind: "person", names: ["Jack Hale", null] },
      ...PEOPLE,
    ];
    const out = scrubber("fixture-salt", people).scrub(
      "Jack is on it. Will said yes."
    );
    expect(out).not.toContain("Jack");
    expect(out).not.toContain("Will");
    expect(
      makeReleaseCheck({ ...sensitive, people: ["Jack Hale", "Will Park"] })(
        out
      )
    ).toEqual([]);
  });

  test("digit runs that can be phone or account numbers", () => {
    expectGone(
      "+1 (415) 555-0123, 415.555.0123, 415/555/0123, acct 12345678, 1733356800.123456",
      ["415", "555", "0123", "12345678", "1733356800"]
    );
  });

  test("every selected channel's name in any casing and spacing", () => {
    expectGone(
      "Billing Alerts, BILLING-ALERTS, billing_alerts, #billing-alerts, ENG, Cust-Initech",
      ["illing", "ILLING", "ENG,", "nitech"]
    );
  });

  test("member names in any casing, including sentence starts", () => {
    const { pseudonymOf } = scrubber();
    const will = pseudonymOf("U01WILL0004");
    expect(clean("Will you check? I will. thanks Will, WILL PARK")).toBe(
      `${will} you check? I will. thanks ${will}, ${will}`
    );
    expectGone("whitfield and DANA and dana", ["whitfield", "DANA", "dana"]);
  });

  test("workspace and org names in any casing", () => {
    expectGone("ACME INC, acme, Globex and globex.io", [
      "acme",
      "ACME",
      "lobex",
    ]);
  });

  test("quoted or code-formatted secrets after any cue", () => {
    expectGone(
      'my password is `hunter two` and the token was "abc def" or "ghi jkl"',
      ["hunter", "abc", "ghi"]
    );
    expectGone("pwd: correct horse battery. Next sentence stays", [
      "horse",
      "battery",
    ]);
  });

  test("raw Slack ids after any separator", () => {
    expectGone("x_C0123ABCD9 D0123ABCD9 (U01DANA0001)", [
      "C0123",
      "D0123",
      "U01DANA",
    ]);
  });

  test("long letter-digit tokens", () => {
    expectGone("token-ish a1b2c3d4e5f6g7h8i9j0k1l2 here", ["a1b2"]);
  });
});

describe("scrub", () => {
  test("GitHub and Linear links keep their shape with pseudonymous owners", () => {
    const out = clean(
      "GitHub bot: https://github.com/useautumn/autumn/pull/7 and https://linear.app/autumn/issue/ENG-12/dana-fixes-billing on github and Linear"
    );
    expect(out).toMatch(KEPT_GITHUB);
    expect(out).toMatch(KEPT_LINEAR);
    expect(out).not.toContain("useautumn");
    expect(out).not.toContain("dana");
    expect(out).toContain("on github and Linear");
    expect(summarize([row(out)]).idRate).toBe(1);
  });

  test("display names split on separators and keep Autumn", () => {
    const { pseudonymOf } = scrubber();
    expect(clean("Tom said Autumn ships today")).toBe(
      `${pseudonymOf("U01TOM00003")} said Autumn ships today`
    );
  });

  test("short names match only capitalised", () => {
    const { pseudonymOf } = scrubber();
    expect(clean("ask Jo, jo-jo stays")).toBe(
      `ask ${pseudonymOf("U01JO000005")}, jo-jo stays`
    );
  });

  test("company tokens, domains and customer channel names are redacted", () => {
    const { channelOf } = scrubber();
    const out = expectGone(
      "Acme Inc and acme renewals; globex.io and Globex; see #cust-initech about Initech; #eng stays named by id",
      ["Acme", "acme", "globex", "Globex", "initech", "Initech", "#eng"]
    );
    expect(out).toContain(`#${channelOf("C01CUST0002")}`);
    expect(out).toContain(`#${channelOf("C01ENG00001")}`);
  });

  test("non-member handles and greeted names are redacted", () => {
    expect(clean("Hi Priya, can @sam.k look? @here")).toBe(
      "Hi [person], can @[person] look? @here"
    );
  });

  test("secrets, markup and non-GitHub/Linear URLs are redacted", () => {
    const { pseudonymOf } = scrubber();
    const out = expectGone(
      [
        "key sk_live_51HxAbCdEfGhIjKl and rk_test_abcdefgh12",
        "jwt eyJhbGciOi.eyJzdWIiOiIx.SflKxwRJSMeKKF2QT4",
        "password: hunter2 and api_key=abc123",
        "short key Ab3dEf7hIj9kLm1nOp2q in code",
        "ping <@U01ROB00002> in <#C09OTHER01|secret-plans>",
        "file https://files.slack.com/files-pri/T1/x.png and https://slack-files.com/T1-F1-abc",
        "stripe https://dashboard.stripe.com/customers/cus_N2x8Kq9 and cus_Q7rT2mPz9x",
        "mail dana@globex.io or call +44 20 7946 0958",
      ].join("\n"),
      [
        "sk_live",
        "rk_test",
        "eyJ",
        "hunter2",
        "abc123",
        "Ab3dEf7",
        "U01ROB00002",
        "C09OTHER01",
        "secret-plans",
        "slack.com",
        "slack-files",
        "stripe.com",
        "cus_",
        "globex",
        "7946",
      ]
    );
    expect(out).toContain(`@${pseudonymOf("U01ROB00002")}`);
    expect(out).toContain("#[channel]");
    expect(out).toContain("[slack-link]");
    expect(out).toContain("[url]");
    expect(out).toContain("[stripe-id]");
  });

  test("leaves dates, versions and issue references alone", () => {
    const kept = "shipped 2026-12-05, v1.2.3, ENG-123 and #42";
    expect(clean(kept)).toBe(kept);
  });
});

describe("release check", () => {
  test("flags every audit probe and class on unscrubbed text", () => {
    const cases: readonly (readonly [string, string])[] = [
      ["Call 4155550123", "number"],
      ["the billing-alerts channel", "channel-name"],
      ["Billing Alerts are noisy", "channel-name"],
      ["see billing_alerts", "channel-name"],
      ['the passphrase is "correct horse"', "secret"],
      ['creds for staging "admin:x"', "secret"],
      ["post in /C0123ABCD9", "slack-id"],
      ["ask WHITFIELD", "name"],
      ["whitfield said", "name"],
      ["acme inc renewal", "place"],
      ["see https://example.com/x", "url"],
      ["mail a@b.io", "email"],
      ["key a1b2c3d4e5f6g7h8i9j0k1l2", "secret"],
      ["DB_PASSWORD=hunter2", "secret"],
      ['"apiToken": "x"', "secret"],
      ["Authorization: Basic dXNlcjpwYXNz", "secret"],
      ["lin_api_abcdefgh12345678", "secret"],
      ["postgresql://app:pw@db/main", "url"],
      ["app:pw@db", "url"],
      ["from 10.0.0.12", "ip"],
      ["card 4242 4242 4242 4242", "number"],
      ["see acme-corp.com", "domain"],
    ];
    for (const [probe, category] of cases) {
      expect(releaseCheck(probe)).toContain(category);
    }
  });

  test("releasable drops and counts flagged messages", () => {
    const { kept, dropped } = releasable(
      [row("fine"), row("Call 4155550123"), row("ask Dana Whitfield")],
      sensitive
    );
    expect(kept.map(({ text }) => text)).toEqual(["fine"]);
    expect(dropped).toEqual({ number: 1, name: 1 });
  });

  test("catches what a scrubber without the names misses", () => {
    const blind = scrubber("fixture-salt", []);
    expect(releaseCheck(blind.scrub("Dana Whitfield owns it"))).toContain(
      "name"
    );
  });

  test("verifyExport counts lines per category and needs shifted stamps", () => {
    const s = scrubber();
    expect(
      verifyExport(jsonl([row(s.scrub("Dana met Acme"))]), sensitive)
    ).toEqual({});
    expect(
      verifyExport(
        jsonl([
          row("Dana met Acme at dana@globex.io, see https://stripe.com/x"),
          row("ok", {
            author: "Dana",
            channel: "eng",
            ts: "1733356800.000100",
          }),
        ]),
        sensitive
      )
    ).toEqual({
      name: 1,
      place: 1,
      email: 1,
      url: 1,
      domain: 1,
      handle: 1,
      author: 1,
      channel: 1,
      ts: 1,
    });
  });
});

describe("retime", () => {
  const offset = 400 * DAY + 17;
  const source = [
    row("a", { ts: "1733356800.000100" }),
    row("b", { ts: "1733356800.000900", thread_ts: "1733356800.000100" }),
    row("c", { ts: "1733360400.123456", thread_ts: "1733356800.000100" }),
    row("d", { ts: "1733443200.000001" }),
  ];
  const shifted = retime(source, offset);

  test("keeps order, threads and gaps but no real stamp", () => {
    const real = new Set(source.map(({ ts }) => ts));
    expect(shifted.some(({ ts }) => real.has(ts))).toBe(false);
    const seconds = shifted.map(({ ts }) => Number(ts));
    expect(seconds).toEqual(seconds.toSorted((a, b) => a - b));
    expect(shifted[1]?.thread_ts).toBe(shifted[0]?.ts);
    expect(shifted[2]?.thread_ts).toBe(shifted[0]?.ts);
    expect(Math.floor(seconds[2] ?? 0) - Math.floor(seconds[0] ?? 0)).toBe(
      3600
    );
    expect(Math.floor(seconds[3] ?? 0) - Math.floor(seconds[0] ?? 0)).toBe(DAY);
    expect(Math.floor(seconds[0] ?? 0)).toBe(1_733_356_800 - offset);
  });

  test("the scrubber's offset is secret per salt and at least a year", () => {
    const { timeOffsetSeconds } = scrubber();
    expect(timeOffsetSeconds).toBeGreaterThanOrEqual(365 * DAY);
    expect(timeOffsetSeconds).not.toBe(scrubber("other").timeOffsetSeconds);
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

  test("authors, mentions and channels are pseudonymous; links keep their shape", () => {
    expect(rows.map(({ channel, author }) => [channel, author])).toEqual([
      [
        scrubbing.channelOf("C01ENG00001"),
        scrubbing.pseudonymOf("U01DANA0001"),
      ],
      [
        scrubbing.channelOf("C01ENG00001"),
        scrubbing.pseudonymOf("U01ROB00002"),
      ],
    ]);
    expect(rows[0]?.text).toMatch(KEPT_GITHUB);
    expect(rows[0]?.text).toStartWith(
      `@${scrubbing.pseudonymOf("U01ROB00002")} can you check the fix (`
    );
    expect(rows[1]?.text).toBe(
      `on it, ${scrubbing.pseudonymOf("U01DANA0001")}`
    );
    expect(
      verifyExport(jsonl(retime(rows, scrubbing.timeOffsetSeconds)), sensitive)
    ).toEqual({});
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

describe("review", () => {
  test("lists only candidate tokens with counts", () => {
    const found = residualCandidates(
      [
        'Priya said "ship it" to person-0a1b2c3d about 4155 and Priya',
        "The Release went out",
      ],
      new Set(["the", "release"])
    );
    expect(found["capitalised words not in the dictionary"]).toEqual([
      ["Priya", 2],
    ]);
    expect(found["digit runs (4 or more digits)"]).toEqual([["4155", 1]]);
    expect(found["quoted strings"]).toEqual([['"ship it"', 1]]);
  });
});

describe("private files", () => {
  const roots: string[] = [];
  const fresh = () => {
    const root = mkdtempSync(join(tmpdir(), "autumn-private-"));
    roots.push(root);
    return root;
  };
  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("writes owner-only files through a verified temp file", () => {
    const dir = join(fresh(), ".private");
    const path = writePrivate(dir, "messages.jsonl", "ok\n", {
      replace: false,
      accept: (content) => content === "ok\n",
    });
    expect(path).toBe(join(dir, "messages.jsonl"));
    expect(statSync(dir).mode % 0o1000).toBe(0o700);
    expect(statSync(join(dir, "messages.jsonl")).mode % 0o1000).toBe(0o600);
    expect(readdirSync(dir)).toEqual(["messages.jsonl"]);
  });

  test("a failed check leaves neither the file nor a temp file", () => {
    const dir = join(fresh(), ".private");
    expect(
      writePrivate(dir, "messages.jsonl", "leak\n", { accept: () => false })
    ).toBeUndefined();
    expect(readdirSync(dir)).toEqual([]);
    expect(() =>
      writePrivate(dir, "messages.jsonl", "x", {
        accept: () => {
          throw new Error("boom");
        },
      })
    ).toThrow("boom");
    expect(readdirSync(dir)).toEqual([]);
  });

  test("refuses a pre-existing output when replacing is off", () => {
    const dir = join(fresh(), ".private");
    writePrivate(dir, "messages.jsonl", "first\n");
    expect(() =>
      writePrivate(dir, "messages.jsonl", "second\n", { replace: false })
    ).toThrow(UnsafePrivatePath);
  });

  test("refuses a symlinked directory or target and cleans stale temp files", () => {
    const root = fresh();
    const real = join(root, "real");
    mkdirSync(real);
    symlinkSync(real, join(root, "linked"));
    expect(() => writePrivate(join(root, "linked"), "a", "x")).toThrow(
      UnsafePrivatePath
    );
    const dir = join(root, ".private");
    mkdirSync(dir);
    writeFileSync(join(root, "elsewhere"), "");
    symlinkSync(join(root, "elsewhere"), join(dir, "messages.jsonl"));
    expect(() => writePrivate(dir, "messages.jsonl", "x")).toThrow(
      UnsafePrivatePath
    );
    expect(() => appendPrivate(dir, "messages.jsonl", "x")).toThrow(
      UnsafePrivatePath
    );
    writeFileSync(join(dir, ".messages.jsonl.abc.tmp"), "stale");
    writePrivate(dir, "other", "x");
    expect(existsSync(join(dir, ".messages.jsonl.abc.tmp"))).toBe(false);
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

  test("every file an autumn run writes stays in the private directory", () => {
    const outputs = runOutputs(
      "autumn",
      `${runOutputs("autumn").dir}/bars.json`
    );
    expect(outputs.private).toBe(true);
    expect(outputs.spend).toBeUndefined();
    for (const path of [outputs.judgeCache, outputs.gatedLog, outputs.freeze]) {
      expect(path?.startsWith(`${outputs.dir}/`)).toBe(true);
    }
    expect(() =>
      runOutputs("autumn", "bench/linking/results/bars.json")
    ).toThrow("private corpus");
    expect(runOutputs("hard").private).toBe(false);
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
