import { makeFixtures } from "../../bench/fixtures";
import type { FixtureEvent } from "../../bench/fixtures/fixture-event";
import type { LedgerEvent } from "../../src/event";

const sampleSize = 128;
const cohortSize = 4096;
const sampleSalt = 0x8_fe_48;
const rank = ({ input }: FixtureEvent) =>
  Bun.hash.xxHash32(input.idempotencyKey, sampleSalt);

const ledgerEvent = (
  { orgId, sourceId, input }: FixtureEvent,
  index: number
): LedgerEvent => ({
  ...input,
  seq: index + 1,
  id: `evt_${(index + 1).toString(36).padStart(26, "0")}`,
  organizationId: orgId,
  sourceId,
  receivedAt: input.occurredAt,
  dedupeKey: input.idempotencyKey,
  timeSource: "occurred",
});

export const backgroundFixture = (fixtureEvents: number) => {
  const { events, people, hotOrgId } = makeFixtures(fixtureEvents);
  let rawEvents = 0;
  let cohort: FixtureEvent[] = [];
  const recentFirst = (a: FixtureEvent, b: FixtureEvent) =>
    b.input.occurredAt.localeCompare(a.input.occurredAt) ||
    b.input.idempotencyKey.localeCompare(a.input.idempotencyKey);
  const latest = () => cohort.sort(recentFirst).slice(0, cohortSize);
  for (const event of events) {
    if (event.orgId === hotOrgId) {
      rawEvents += 1;
      cohort.push(event);
      if (cohort.length === 2 * cohortSize) {
        cohort = latest();
      }
    }
  }
  cohort = latest().reverse();
  const selected = new Set(
    cohort
      .toSorted((a, b) => rank(a) - rank(b))
      .slice(0, sampleSize)
      .map(({ input }) => input.idempotencyKey)
  );
  const primary: LedgerEvent[] = [];
  const context: LedgerEvent[] = [];
  cohort.forEach((row, index) => {
    const target = selected.has(row.input.idempotencyKey) ? primary : context;
    target.push(ledgerEvent(row, index));
  });
  return {
    orgId: hotOrgId,
    rawEvents,
    primary,
    context,
    members: people
      .filter(({ orgId }) => orgId === hotOrgId)
      .map(({ personId, displayName, actorKeys }) => ({
        personId,
        displayName,
        actorKeys,
        verifiedEmails: [],
      })),
  };
};
