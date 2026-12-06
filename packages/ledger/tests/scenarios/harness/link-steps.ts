import { assertLinks } from "../../support/test-links";
import { cast, type Who } from "../org/cast";
import type { Org } from "./synthetic-org";

export const rejectLinks = (
  org: Org,
  from: string,
  to: readonly string[],
  by: Who
) =>
  assertLinks(
    org.id,
    to.map((target) => ({
      from,
      to: target,
      rel: "discusses",
      tier: "rejected" as const,
      method: "decision",
      confidence: 1,
      decidedBy: cast[by].person,
    }))
  );
