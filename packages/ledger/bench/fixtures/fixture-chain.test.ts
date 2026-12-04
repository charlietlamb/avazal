import { expect, test } from "bun:test";
import { makeFixtures } from "../fixtures";
import type { FixtureEvent, FixtureEventKey } from "./fixture-event";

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
    const { provenance, commit } = truth.paths;
    expect(provenance.map(({ rel, basis }) => [rel, basis])).toEqual(
      truth.scenario === "human-p0"
        ? [
            ["contains", "asserted"],
            ["fixes", "verified"],
          ]
        : [
            ["contains", "asserted"],
            ["from", "asserted"],
            ["for", "asserted"],
          ]
    );
    const nodes = [deploy, pr, ...(session ? [session] : []), ticket];
    expect(provenance.map(({ from }) => from.idempotencyKey)).toEqual(
      nodes.slice(0, -1).map(({ input }) => input.idempotencyKey)
    );
    expect(provenance.map(({ to }) => to.idempotencyKey)).toEqual(
      nodes.slice(1).map(({ input }) => input.idempotencyKey)
    );
    expect(commit.map(({ to, rel, basis }) => [to.type, rel, basis])).toEqual([
      ["github.commit.pushed", "contains", "verified"],
    ]);
    for (const { from, to, rel, basis } of [...provenance, ...commit]) {
      const [origin, target] = getInputs([from, to], events);
      const refIndex = origin.input.refs.findIndex(
        (reference) =>
          reference.to === target.input.subject && reference.rel === rel
      );
      expect(refIndex).toBeGreaterThanOrEqual(0);
      expect(origin.refBasis[refIndex]).toBe(basis);
    }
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
