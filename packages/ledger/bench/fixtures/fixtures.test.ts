import { expect, test } from "bun:test";
import { makeFixtures } from "../fixtures";
import type { FixtureEvent, FixtureEventKey } from "./fixture-event";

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

const getInputs = (
  keys: readonly FixtureEventKey[],
  actual: ReadonlyMap<string, FixtureEvent>
) =>
  keys.map((key) => {
    const item = actual.get(key.idempotencyKey);
    if (!item) {
      throw new Error(`Missing fixture row ${key.idempotencyKey}`);
    }
    expect(item.input).toMatchObject(key);
    return item;
  });

const ofType = (items: readonly FixtureEvent[], type: string) => {
  const item = items.find(({ input }) => input.type === type);
  if (!item) {
    throw new Error(`Missing fixture of type ${type}`);
  }
  return item;
};

test("known deployment and PR chains distinguish P0 provenance and verified identities", () => {
  const fixtures = makeFixtures();
  const targets = fixtures.chains.filter(
    ({ orgId }) => orgId === fixtures.hotOrgId
  );
  const keys = new Set(
    targets.flatMap(({ events, decoyEvents }) =>
      [...events, ...decoyEvents].map(({ idempotencyKey }) => idempotencyKey)
    )
  );
  const events = new Map<string, FixtureEvent>();
  for (const item of fixtures.events) {
    if (keys.has(item.input.idempotencyKey)) {
      events.set(item.input.idempotencyKey, item);
    }
  }
  const people = fixtures.people.filter(
    ({ orgId }) => orgId === fixtures.hotOrgId
  );
  expect(fixtures.chains).toHaveLength(300);
  expect(targets.map(({ matchesP0Trigger }) => matchesP0Trigger)).toEqual([
    true,
    false,
    false,
  ]);
  expect(
    people.filter(({ displayName }) => displayName === "Alex Chen")
  ).toHaveLength(2);

  for (const truth of targets) {
    const rows = getInputs(truth.events, events);
    const decoys = getInputs(truth.decoyEvents, events);
    const deploy = ofType(rows, "github.deployment.succeeded");
    const pr = ofType(rows, "github.pull_request.opened");
    const session = rows.find(
      ({ input }) => input.type === "agent.session.completed"
    );
    const ticket = ofType(rows, "linear.issue.created");
    const slack = ofType(rows, "slack.message.posted");
    const falseTicket = ofType(decoys, "linear.issue.created");
    const impersonator = ofType(decoys, "slack.message.posted");
    expect(deploy.input.subject).toBe(truth.deploySubject);
    expect(pr.input.subject).toBe(truth.prSubject);
    expect(deploy.input.refs).toContainEqual({
      to: truth.prSubject,
      rel: "contains",
    });
    expect(pr.input.refs[0]).toEqual({
      to: ticket.input.subject,
      rel: "fixes",
    });
    expect(pr.refBasis[0]).toBe("verified");
    expect(ticket.input.data?.priority).toBe(
      truth.scenario === "agent-p1" ? "P1" : "P0"
    );
    expect(session?.input.data?.tokenCostUsd ?? null).toBe(truth.tokenCostUsd);
    expect(pr.input.refs.some(({ rel }) => rel === "from")).toBe(
      truth.scenario !== "human-p0"
    );
    expect(falseTicket.input.data?.priority).toBe("P0");
    if (truth.scenario === "agent-p1") {
      expect(pr.input.refs.at(-1)).toEqual({
        to: falseTicket.input.subject,
        rel: "fixes",
      });
      expect(pr.refBasis.at(-1)).toBe("derived");
    }
    expect(impersonator.refBasis[0]).toBe("derived");
    expect(pr.input.actor).toBe(people[0].actorKeys[0]);
    expect(slack.input.actor).toBe(people[0].actorKeys[1]);
    expect(people.flatMap(({ actorKeys }) => actorKeys)).not.toContain(
      impersonator.input.actor
    );
    expect(impersonator.input.data?.displayName).toBe(people[0]?.displayName);
  }
});
