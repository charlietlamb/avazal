import { assertLinks } from "../../support/test-links";
import { cast, type Who } from "../org/cast";
import type { Org } from "./synthetic-org";

export interface Decision {
  readonly by: Who;
  readonly from: string;
  readonly rel: string;
  readonly tier: "confirmed" | "rejected";
  readonly to: string;
}

export const decide = (org: Org, decision: Decision) =>
  assertLinks(org.id, [
    {
      from: decision.from,
      to: decision.to,
      rel: decision.rel,
      tier: decision.tier,
      method: "decision",
      confidence: 1,
      decidedBy: cast[decision.by].person,
    },
  ]);
