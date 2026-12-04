import { expect, test } from "bun:test";
import { makeFixtures } from "../fixtures";

test("100k canonical deliveries and exact replays exercise skewed, noisy history", () => {
  const fixtures = makeFixtures();
  const deliveries = new Set<string>();
  const orgs = new Set<string>();
  const sources = new Set<string>();
  const harnesses = new Set<unknown>();
  const dates = new Set<string>();
  const search = new Set<string>();
  const replays = new Map(
    Array.from(fixtures.replays, (item) => [item.input.idempotencyKey, item])
  );

  let total = 0;
  let previous = "";
  let late = 0;
  let bots = 0;
  let hot = 0;
  let unlinked = 0;
  const replayCount = replays.size;

  for (const item of fixtures.events) {
    const { input, orgId, source } = item;
    total++;
    deliveries.add(input.idempotencyKey);
    orgs.add(orgId);
    sources.add(source);
    dates.add(input.occurredAt.slice(0, 10));
    late += Number(input.occurredAt < previous);
    bots += Number(input.actor?.includes(":bot:") === true);
    hot += Number(orgId === fixtures.hotOrgId);
    unlinked += Number(input.refs.length === 0);
    previous = input.occurredAt;

    if (source === "agent") {
      harnesses.add(input.data?.harness);
    }
    if (`${input.title} ${input.text}`.includes(fixtures.searchQuery)) {
      search.add(input.title);
    }
    const replay = replays.get(input.idempotencyKey);
    if (replay) {
      expect(item).toEqual(replay);
      replays.delete(input.idempotencyKey);
    }
  }

  expect(total).toBe(100_000);
  expect(deliveries.size).toBe(total);
  expect(orgs.size).toBe(100);
  expect(sources).toEqual(new Set(["github", "slack", "agent", "generic"]));
  expect(harnesses).toEqual(new Set(["capy", "codex"]));
  expect(replayCount).toBeGreaterThan(500);
  expect(replays.size).toBe(0);
  expect(dates.size).toBeGreaterThan(60);
  expect(dates.has(fixtures.todayStart.slice(0, 10))).toBe(true);
  expect(search.size).toBeGreaterThan(10);
  expect(hot).toBeWithin(40_000, 50_000);
  expect(late).toBeGreaterThan(5000);
  expect(bots).toBeGreaterThan(10_000);
  expect(unlinked).toBeGreaterThan(50_000);
});

test("1M rows retain the same ground truth and canonical keys without a preallocated corpus", () => {
  const fixtures = makeFixtures(1_000_000);
  let noise = 0;
  const chains = new Set<string>();
  for (const { input } of fixtures.events) {
    if (input.idempotencyKey.startsWith("noise-")) {
      if (input.idempotencyKey !== `noise-${noise}`) {
        throw new Error(`Unexpected noise delivery: ${input.idempotencyKey}`);
      }
      noise++;
    } else {
      if (chains.has(input.idempotencyKey)) {
        throw new Error(`Repeated truth delivery: ${input.idempotencyKey}`);
      }
      chains.add(input.idempotencyKey);
    }
  }
  expect(noise + chains.size).toBe(1_000_000);
  expect(fixtures.chains).toEqual(makeFixtures().chains);
  expect(fixtures.events[Symbol.iterator]().next().value).toEqual(
    makeFixtures(1_000_000).events[Symbol.iterator]().next().value
  );
}, 20_000);
