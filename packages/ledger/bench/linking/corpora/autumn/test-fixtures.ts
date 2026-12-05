import { expect } from "bun:test";
import type { Inline, RichText } from "@avazal/schema/chat/messages/rich-text";
import { type ExportRow, encodeLine } from "./row";
import type { SourceMessage } from "./rows";
import { makeScrubber, type Person } from "./scrub";
import { makeReleaseCheck, type Sensitive } from "./verify";

export const PEOPLE: readonly Person[] = [
  { id: "U01DANA0001", kind: "person", names: ["Dana Whitfield", "dana"] },
  { id: "U01ROB00002", kind: "person", names: ["Rob Ortiz", null] },
  { id: "U01TOM00003", kind: "person", names: ["Tom Reyes", "Tom | Autumn"] },
  { id: "U01WILL0004", kind: "person", names: ["Will Park", null] },
  { id: "U01JO000005", kind: "person", names: ["Jo", null] },
  { id: "B01GITHUB06", kind: "bot", names: ["GitHub", "github"] },
  { id: "B01LINEAR07", kind: "app", names: ["Linear", null] },
];
export const COMPANIES = [
  "Autumn",
  "Acme Inc",
  "globex.io",
  "Avazal Inc",
  null,
];
export const CHANNELS = [
  { id: "C01ENG00001", name: "eng", shared: false },
  { id: "C01CUST0002", name: "cust-initech", shared: false },
  { id: "C01BILL0003", name: "billing-alerts", shared: false },
];

export const sensitive: Sensitive = {
  channels: CHANNELS.map(({ name }) => name),
  people: PEOPLE.filter(({ kind }) => kind === "person").flatMap(
    ({ names }) => names
  ),
  places: COMPANIES,
  stamps: new Set(["1733356800.000100"]),
};
export const releaseCheck = makeReleaseCheck(sensitive);

export const scrubber = (salt = "fixture-salt", people = PEOPLE) =>
  makeScrubber({ salt, people, companies: COMPANIES, channels: CHANNELS });

export const clean = (text: string) => {
  const out = scrubber().scrub(text);
  expect(releaseCheck(out)).toEqual([]);
  return out;
};

export const scrubbed = (text: string, leaked: readonly string[]) => {
  const out = scrubber().scrub(text);
  for (const each of leaked) {
    expect(out).not.toContain(each);
  }
  return out;
};

export const secretDropped = (text: string, leaked: readonly string[]) => {
  expect(releaseCheck(text)).toContain("secret-context");
  const out = scrubbed(text, leaked);
  expect(releaseCheck(out)).toContain("secret-context");
  return out;
};

export const expectGone = (text: string, leaked: readonly string[]) => {
  const out = clean(text);
  for (const each of leaked) {
    expect(out).not.toContain(each);
  }
  return out;
};

export const section = (...inlines: Inline[]): RichText => ({
  blocks: [{ _tag: "Section", inlines }],
});
export const text = (value: string) => section({ _tag: "Text", text: value });

export const message = (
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

export const row = (
  value: string,
  overrides: Partial<ExportRow> = {}
): ExportRow => ({
  ts: "1600000000.000001",
  thread_ts: null,
  channel: scrubber().channelOf("C01ENG00001"),
  author: scrubber().pseudonymOf("U01DANA0001"),
  text: value,
  ...overrides,
});

const MODULUS = 2_147_483_647;

export const random = (seed: number) => {
  let state = seed % MODULUS || 1;
  return () => {
    state = (state * 48_271) % MODULUS;
    return (state - 1) / (MODULUS - 1);
  };
};

export const jsonl = (rows: readonly ExportRow[]) =>
  rows.map((each) => `${encodeLine(each)}\n`).join("");
