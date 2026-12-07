import { describe, expect, test } from "bun:test";
import { type Linked, shortlist } from "../../src/links/judge/shortlist";
import type { DocKind, WorkDoc } from "../../src/links/judge/work-doc";
import { seed } from "../../src/links/model/seed";

const CHARLIE = "per_charlie";
const AYUSH = "per_ayush";
const DPA = "linear:AUT-38";

const at = (time: string) => Date.parse(`2026-12-07T${time}Z`);

const doc = (
  subject: string,
  kind: DocKind,
  first: string,
  last: string,
  people: readonly string[],
  title = subject,
  lines: readonly string[] = []
): WorkDoc => ({
  subject,
  kind,
  firstEvent: `evt_${subject}`,
  title,
  lines,
  people: new Set(people),
  first: at(first),
  last: at(last),
});

const pr = (n: string, first: string, last: string, shared: boolean) =>
  doc(
    `github:useautumn/${n}`,
    "pull request",
    first,
    last,
    shared ? [CHARLIE] : ["github:user:other"]
  );

const ticket = (key: string, time: string, people: readonly string[]) =>
  doc(`linear:${key}`, "ticket", time, time, people);

const source = doc(
  "slack:C0AM2CY6BB8:1796664560.746249",
  "thread",
  "17:29:20",
  "17:29:54",
  [CHARLIE, AYUSH],
  "@Ayush to add to the DPA Trigger.dev — Background job execution Tinybird — Usage analytics Sentry — Error monitoring Confluent — Event streaming Neon",
  [
    "Charlie: @Ayush to add to the DPA Trigger.dev — Background job execution Tinybird — Usage analytics Sentry — Error monitoring Confluent — Event streaming Neon",
    "Ayush: > Svix — Webhook delivery; add to the Trust Center too we also need motherduck but they dont have public DPAs - can you maybe draft an email to those team",
  ]
);

const others = [
  pr("autumn/pull/6811", "11:07:22", "17:31:00", true),
  ticket("AUT-37", "17:28:18", ["linear:app:31294a88"]),
  ticket("AUT-14", "17:09:42", ["linear:user:f1c8fa2a"]),
  ticket("AUT-35", "17:08:26", ["linear:user:f1c8fa2a"]),
  pr("autumn/pull/6858", "16:54:19", "16:56:58", true),
  pr("autumn/pull/6857", "16:50:52", "16:50:58", true),
  pr("autumn/pull/6852", "13:33:15", "16:47:01", true),
  ticket("AUT-15", "16:35:30", ["linear:user:f1c8fa2a"]),
  pr("ai/pull/94", "16:08:26", "16:19:16", true),
  pr("autumn/pull/6854", "15:32:42", "16:15:16", false),
  pr("autumn/pull/6856", "16:06:32", "16:10:07", true),
  pr("autumn/pull/6799", "15:56:37", "15:56:37", true),
  pr("autumn/pull/6855", "15:33:41", "15:33:49", false),
  pr("autumn/pull/6593", "15:32:20", "15:32:21", false),
  pr("autumn/pull/6853", "15:32:16", "15:32:23", false),
  pr("autumn/pull/6845", "11:07:59", "15:29:07", true),
  pr("autumn/pull/6849", "15:28:14", "15:28:14", true),
  pr("infra/pull/498", "14:55:23", "14:58:01", false),
  pr("ai/pull/93", "13:26:48", "13:46:14", true),
  pr("autumn/pull/6850", "11:12:56", "13:38:01", true),
  pr("autumn/pull/6844", "11:42:17", "13:34:48", false),
  pr("infra/pull/494", "11:41:33", "13:20:55", false),
  pr("infra/pull/495", "13:21:39", "13:21:39", false),
  pr("infra/pull/496", "13:21:01", "13:21:13", false),
  pr("infra/pull/497", "11:15:18", "13:21:29", false),
  pr("autumn/pull/6840", "11:27:23", "12:57:26", false),
  pr("ai/pull/92", "12:26:08", "12:36:54", true),
  pr("autumn/pull/6851", "12:26:54", "12:26:55", false),
  pr("alchemy/pull/245", "11:11:02", "11:41:08", false),
  pr("infra/pull/492", "11:41:06", "11:41:06", false),
  pr("infra/pull/493", "11:41:12", "11:41:28", false),
  pr("autumn/pull/6760", "11:33:35", "11:35:48", false),
  pr("autumn/pull/5488", "11:26:48", "11:26:48", false),
  pr("alchemy/pull/246", "11:10:59", "11:11:35", false),
];

const poolWith = (title: string) => [
  ...others.slice(0, 13),
  doc(DPA, "ticket", "15:30:39", "15:34:14", [AYUSH], title),
  ...others.slice(13),
];

const usualInProd: Linked = new Map([["usual", new Map()]]);

const usualCountingJudgedLinks: Linked = new Map([
  [
    "usual",
    new Map([
      ["github:useautumn/autumn/pull/6811", 3],
      ["github:useautumn/autumn/pull/6854", 2],
      ["linear:AUT-14", 2],
      [DPA, 2],
      ["github:useautumn/autumn/pull/6799", 1],
    ]),
  ],
]);

const run = (title: string, linked: Linked) =>
  shortlist(source, poolWith(title), {
    cited: new Set(),
    kept: new Set(),
    linked,
    signals: seed.signals,
    size: 6,
  });

const rankOf = (result: ReturnType<typeof shortlist>) =>
  result.ranked.findIndex(({ doc: found }) => found.subject === DPA);

describe("Autumn #team DPA thread, 2026-12-07 17:29", () => {
  test("the pool matches the judge log: 35 candidates", () => {
    expect(poolWith("AUT-38")).toHaveLength(35);
  });

  test("AUT-38 is shortlisted when its title shares no word with the thread", () => {
    const result = run("AUT-38", usualInProd);
    console.log(
      "prod signals, title without shared words:",
      result.ranked.map(({ doc: found, score }) => [
        found.subject,
        Math.round(score * 1e4) / 1e4,
      ])
    );
    expect(rankOf(result)).toBeGreaterThanOrEqual(0);
  });

  test("AUT-38 is shortlisted once the usual signal counts judged discusses links", () => {
    expect(rankOf(run("AUT-38", usualCountingJudgedLinks))).toBeGreaterThanOrEqual(0);
  });

  test("AUT-38 is shortlisted when its title names the DPA", () => {
    expect(rankOf(run("DPA with subprocessors", usualInProd))).toBeGreaterThanOrEqual(0);
  });
});
