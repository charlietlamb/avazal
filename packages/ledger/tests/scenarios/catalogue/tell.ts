import { Effect } from "effect";
import type { News } from "../../../src/schema/inbox";
import type { Org } from "../harness/synthetic-org";
import {
  GLOBEX_CHAIN,
  globexAbandoned,
  globexMerged,
  globexShipped,
} from "../stories/globex";
import { globexPark } from "../stories/roots";
import { type Scenario, type Step, scenario } from "./scenario";

const tellAfter = (
  name: string,
  finish: (org: Org) => Step<unknown>,
  news: News
) =>
  scenario({
    name,
    story: (org) => Effect.tap(globexPark(org), () => finish(org)),
    sees: ({ ask }) => ({
      charlie: {
        needsYou: [
          {
            root: ask,
            shownAs: "tell",
            cause: `finished ${news}`,
            chain: GLOBEX_CHAIN,
          },
        ],
      },
      maya: { needsYou: [] },
    }),
  });

export const tellWordings: readonly Scenario[] = [
  tellAfter("tell: a deploy of the chain reads is live", globexShipped, "live"),
  tellAfter(
    "tell: a merge with no deploy source reads fixed, rolling out",
    globexMerged,
    "rollingOut"
  ),
  tellAfter(
    "tell: a closed pull request and canceled ticket read won't ship",
    globexAbandoned,
    "wontShip"
  ),
];
