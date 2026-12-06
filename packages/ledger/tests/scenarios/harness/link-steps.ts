import { Effect } from "effect";
import { cast, type Who } from "../org/cast";
import { askOf } from "./inbox-view";
import type { Org } from "./synthetic-org";

export interface Decision {
  readonly by: Who;
  readonly from: string;
  readonly rel: string;
  readonly tier: "confirmed" | "rejected";
  readonly to: string;
}

export const decide = (org: Org, { by, ...decision }: Decision) =>
  org.transport.decide({ ...decision, decidedBy: cast[by].person });

export const unlink = (org: Org, root: string, by: Who) =>
  Effect.gen(function* () {
    const links = yield* org.transport.links(askOf(org, by, root));
    const shown = links.filter(
      (link) => link.rel !== "replies_to" && link.tier !== "rejected"
    );
    if (shown.length === 0) {
      return yield* Effect.dieMessage(`${root} has no chain link`);
    }
    yield* Effect.forEach(shown, ({ from, to, rel }) =>
      decide(org, { from, to, rel, tier: "rejected", by })
    );
  });
