import { Effect } from "effect";
import type { LedgerEvent } from "../../src/event";
import type { SearchQuery, SearchResult } from "../../src/read";

const sampleSize = 128;
const cohortSize = 4096;
const sampleSalt = 0x8_fe_48;
const fixtureSource = /^src_[0-9a-z]{26}$/u;
const rank = ({ dedupeKey }: LedgerEvent) =>
  Bun.hash.xxHash32(dedupeKey, sampleSalt);

export type SearchBackground = (args: {
  readonly payload: typeof SearchQuery.Type;
}) => Effect.Effect<typeof SearchResult.Type, unknown>;

const membersOf = (events: readonly LedgerEvent[]) => {
  const members = new Map<
    string,
    { displayName: string; actorKeys: Set<string> }
  >();
  for (const { person, actor } of events) {
    if (person && actor) {
      const member = members.get(person.id) ?? {
        displayName: person.name,
        actorKeys: new Set<string>(),
      };
      member.actorKeys.add(actor);
      members.set(person.id, member);
    }
  }
  return [...members].map(([personId, { displayName, actorKeys }]) => ({
    personId,
    displayName,
    actorKeys: [...actorKeys],
    verifiedEmails: [],
  }));
};

export const backgroundFixture = (search: SearchBackground, orgId: string) =>
  Effect.gen(function* () {
    const events: LedgerEvent[] = [];
    let cursor: string | undefined;
    do {
      const page = yield* search({
        payload: {
          cursor,
          format: "detailed",
          limit: 100,
          to: "2026-06-30T23:59:59.999Z",
        },
      });
      if (page.items.some(({ organizationId }) => organizationId !== orgId)) {
        return yield* Effect.fail(new Error("Background sample org mismatch"));
      }
      events.push(
        ...page.items.filter(({ sourceId }) => fixtureSource.test(sourceId))
      );
      cursor = page.nextCursor ?? undefined;
    } while (cursor && events.length < cohortSize);
    const cohort = events.slice(0, cohortSize).sort((a, b) => a.seq - b.seq);
    if (cohort.length < sampleSize) {
      return yield* Effect.fail(
        new Error("Background fixture has too few visible sample rows")
      );
    }
    const selected = new Set(
      cohort
        .toSorted((a, b) => rank(a) - rank(b) || a.seq - b.seq)
        .slice(0, sampleSize)
        .map(({ id }) => id)
    );
    return {
      primary: cohort.filter(({ id }) => selected.has(id)),
      context: cohort.filter(({ id }) => !selected.has(id)),
      members: membersOf(cohort),
    };
  }).pipe(Effect.withSpan("ScenarioJev.backgroundFixture"));
