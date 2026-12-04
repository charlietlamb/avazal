import type { Decision } from "../../src/links/cascade";

export const decisionClass = (
  d: Pick<Decision, "kind" | "rel" | "sourceKind">
) => (d.rel === "touches" ? "touches" : `${d.sourceKind}→${d.kind}`);
