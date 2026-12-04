import { buildItem } from "./item";
import { type Near, takeConcept } from "./orgs";
import { prEvidences, rollSpec } from "./spec";
import type { Spec } from "./spec-types";
import type { Org, Out, Recent } from "./types";

export const grow = (
  org: Org,
  out: Out,
  t0: number,
  over: Partial<Spec> = {},
  near?: Near
) =>
  buildItem(
    org,
    out,
    rollSpec(org.rng, t0, over),
    takeConcept(
      org,
      near?.concept.domain ?? org.rng.pick(org.teams).domain,
      near
    )
  );

export const single = (org: Org) => prEvidences(org.rng, 1);

export const earlier = (
  org: Org,
  field: "key" | "number"
): Recent | undefined => {
  const pool = org.history.slice(-80).filter((entry) => entry[field]);
  if (!pool.length) {
    return;
  }
  const entry = org.rng.pick(pool);
  return field === "key"
    ? { ...entry, number: undefined }
    : { ...entry, key: undefined };
};
