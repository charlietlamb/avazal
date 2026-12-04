import { chainVariants, makeChain } from "./fixtures/fixture-chain";
import {
  FIXTURE_AS_OF,
  FIXTURE_HOT_ORG_ID,
  FIXTURE_ORG_COUNT,
  FIXTURE_SEARCH_QUERY,
  FIXTURE_TODAY_START,
} from "./fixtures/fixture-event";
import { noiseEvent } from "./fixtures/fixture-noise";
import { makePeople } from "./fixtures/fixture-people";

export const makeFixtures = (count = 100_000) => {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError("Fixture count must be a non-negative safe integer");
  }
  let noiseCount = count;
  const cases = chainVariants
    .flatMap((_, variant) =>
      Array.from({ length: FIXTURE_ORG_COUNT }, (_, org) => ({ org, variant }))
    )
    .flatMap(({ org, variant }) => {
      if (noiseCount === 0) {
        return [];
      }
      const chain = makeChain(org, variant);
      if (chain.rows.length > noiseCount) {
        return [];
      }
      noiseCount -= chain.rows.length;
      return [chain];
    });

  return {
    events: {
      *[Symbol.iterator]() {
        for (let index = 0; index < noiseCount; index++) {
          yield noiseEvent(index);
        }
        for (const chain of cases) {
          yield* chain.rows;
        }
      },
    },
    replays: {
      *[Symbol.iterator]() {
        for (let index = 0; index < noiseCount; index += 211) {
          yield noiseEvent(index);
        }
        for (const chain of cases) {
          yield chain.deploy;
        }
      },
    },
    chains: cases.map(({ truth }) => truth),
    people: makePeople(),
    hotOrgId: FIXTURE_HOT_ORG_ID,
    asOf: FIXTURE_AS_OF,
    todayStart: FIXTURE_TODAY_START,
    searchQuery: FIXTURE_SEARCH_QUERY,
  };
};
