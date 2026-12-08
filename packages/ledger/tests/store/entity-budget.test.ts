import { expect, test } from "bun:test";
import { Schema } from "effect";
import { TOKEN_BUDGET, tokensOf } from "../../src/api/budget";
import { EntityView } from "../../src/schema/entities-get";
import { OMITTED, withinBudget } from "../../src/store/entities/entity-budget";

const WORK = "wrk_3m86gqr4iprv69040wrdx7rlik";
const eventId = (index: number) => `evt_${String(index).padStart(26, "0")}`;
const BOUNDED_MS = 1000;
const LONE_SURROGATE_ESCAPE = /\\ud[89a-f]/i;
const UNICODE = "決定🚀é👩‍💻";

const decode = Schema.decodeUnknownSync(EntityView);
const serialized = (view: EntityView) =>
  JSON.stringify(Schema.encodeSync(EntityView)(view));

const citation = (index: number) => ({
  ref: { kind: "event", id: eventId(index) },
  uri: `avazal://o/entities/event/${eventId(index)}`,
  title: `${UNICODE} merged the importer ${index}`,
  occurredAt: "2026-12-08T22:06:00.000Z",
});

const workView = (members: number, uri = `avazal://o/entities/work/${WORK}`) =>
  decode({
    entity: {
      ref: { kind: "work", id: WORK },
      uri,
      title: "Ship the importer",
      key: "ENG-1",
      board: "shipped",
      state: "closed",
      members: Array.from({ length: members }, (_, index) => ({
        subject: `slack:C0123456789:1796000000.${String(index).padStart(6, "0")}`,
        kind: "part_of",
      })),
      waiting: [],
    },
    links: [],
    evidence: [citation(0)],
  });

const eventView = (text: string, evidence: number) =>
  decode({
    entity: {
      ref: { kind: "event", id: eventId(99_999) },
      uri: `avazal://o/entities/event/${eventId(99_999)}`,
      title: `${UNICODE} release notes`,
      sourceId: "src_slack",
      subject: { kind: "subject", id: "slack:C0123456789:1796000000.000001" },
      type: "slack.message.posted",
      seq: 1,
      occurredAt: "2026-12-08T22:06:00.000Z",
      text,
    },
    links: [],
    evidence: Array.from({ length: evidence }, (_, index) => citation(index)),
  });

const bounded = (view: EntityView) => {
  const started = performance.now();
  const result = withinBudget(view);
  expect(performance.now() - started).toBeLessThan(BOUNDED_MS);
  return result;
};

const expectWithinBudget = (view: EntityView) => {
  const wire = serialized(view);
  expect(tokensOf(JSON.parse(wire))).toBeLessThanOrEqual(TOKEN_BUDGET);
  expect(wire.isWellFormed()).toBe(true);
  expect(wire).not.toMatch(LONE_SURROGATE_ESCAPE);
  expect(view.omitted).toBe(OMITTED);
};

test("a work item with thousands of members returns trimmed instead of spinning", () => {
  const view = workView(2169);
  expect(tokensOf(JSON.parse(serialized(view)))).toBeGreaterThan(TOKEN_BUDGET);

  const result = bounded(view);

  expectWithinBudget(result);
  expect(result.evidence).toHaveLength(1);
  expect(
    "members" in result.entity ? result.entity.members.length : 0
  ).toBeGreaterThan(0);
});

test("an entity whose own text exhausts the budget is clipped on a code point boundary", () => {
  const view = eventView(UNICODE.repeat(40_000), 200);

  const result = bounded(view);

  expectWithinBudget(result);
  expect(
    "text" in result.entity ? result.entity.text?.length : 0
  ).toBeGreaterThan(0);
});

test("non-ASCII text is budgeted by its UTF-8 size, not its UTF-16 length", () => {
  const ascii = "a".repeat(TOKEN_BUDGET * 3);
  const emoji = "🚀".repeat((TOKEN_BUDGET * 3) / 2);
  expect(ascii.length).toBe(emoji.length);

  expect(withinBudget(eventView(ascii, 0)).omitted).toBeUndefined();
  expectWithinBudget(bounded(eventView(emoji, 0)));
});

test("a trimmed view fits the budget with the omitted note attached, at the exact boundary", () => {
  const view = (pad: number) => eventView("a".repeat(10_000 + pad), 186);
  const kept = (pad: number) => {
    const full = view(pad);
    return { ...full, evidence: full.evidence.slice(0, 93) };
  };
  const pads = Array.from({ length: 2000 }, (_, pad) => pad);
  const edge = pads.find(
    (pad) => tokensOf(JSON.parse(serialized(kept(pad)))) === TOKEN_BUDGET
  );
  expect(edge).toBeDefined();
  expect(
    tokensOf(JSON.parse(serialized({ ...kept(edge ?? 0), omitted: OMITTED })))
  ).toBeGreaterThan(TOKEN_BUDGET);

  for (const pad of pads.slice(Math.max(0, (edge ?? 0) - 120), edge)) {
    expectWithinBudget(bounded(view(pad)));
  }
  expectWithinBudget(bounded(view(edge ?? 0)));
});

test("a view that cannot shrink below the budget still returns, over budget and marked", () => {
  const view = workView(0, `avazal://${"x".repeat(40_000)}`);

  const result = bounded(view);

  expect(result.omitted).toBe(OMITTED);
  expect(result.evidence).toHaveLength(0);
  expect(tokensOf(JSON.parse(serialized(result)))).toBeGreaterThan(
    TOKEN_BUDGET
  );
});

test("a view within the budget is returned unchanged", () => {
  const view = workView(10);

  expect(withinBudget(view)).toBe(view);
});
