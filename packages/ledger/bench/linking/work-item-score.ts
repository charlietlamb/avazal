import { isAnchor, subjectKind } from "../../src/links/subject-kind";
import { clopperLower, ratio } from "./tally";
import { edgeKey, type Truth } from "./truth";

export const workItemScope =
  "chosen suggestions on held-out thread roots → PRs/tickets; work items use corpus target ownership (Avazal reference groups, not membership labels). Precision lower bounds are one-sided 95% Clopper–Pearson, descriptive only because predictions can be correlated.";

export interface WorkItemPick {
  readonly rel: string;
  readonly source: string;
  readonly target: string;
}

const inScope = ({ source, rel, target }: WorkItemPick, truth: Truth) =>
  rel !== "touches" &&
  subjectKind(source) === "message" &&
  isAnchor(subjectKind(target)) &&
  truth.splitOf(source) === "test";

const linkKeys = ({ source, rel, target }: WorkItemPick) => ({
  edge: edgeKey(source, rel, target),
  endpoint: edgeKey(source, "", target),
});

export const workItemLabels = (truth: Truth) => {
  const links = truth.links
    .map((link) => ({ ...link, target: link.to }))
    .filter((link) => inScope(link, truth));
  const goldEdges = new Set(links.map((link) => linkKeys(link).edge));
  const goldEndpoints = new Set(links.map((link) => linkKeys(link).endpoint));
  const goldItems = new Set(
    links.map(({ source, workItem }) => edgeKey(source, "", workItem))
  );
  return {
    goldEdges,
    goldEndpoints,
    goldItems,
    assess: (pick: WorkItemPick) => {
      const { edge, endpoint } = linkKeys(pick);
      const owners = truth.itemsOf(pick.target);
      const [owner] = owners;
      const item =
        owners.size === 1 && owner !== undefined
          ? edgeKey(pick.source, "", owner)
          : undefined;
      if (item === undefined) {
        const itemOutcome = owners.size === 0 ? "unmapped" : "ambiguous";
        return { edge, endpoint, item, itemOutcome } as const;
      }
      const itemOutcome = goldItems.has(item) ? "correct" : "wrong";
      return { edge, endpoint, item, itemOutcome } as const;
    },
  };
};

export const precisionLower95 = (correct: number, predicted: number) =>
  predicted === 0 ? null : clopperLower(correct, predicted);

export const workItemMetrics = (
  correct: number,
  predicted: number,
  labelled: number
) => ({
  correct,
  predicted,
  labelled,
  precision: ratio(correct, predicted),
  precisionLower95: precisionLower95(correct, predicted),
  recall: ratio(correct, labelled),
});

const metrics = (predicted: ReadonlySet<string>, gold: ReadonlySet<string>) =>
  workItemMetrics(
    [...predicted].filter((key) => gold.has(key)).length,
    predicted.size,
    gold.size
  );

export const workItemScore = (picks: readonly WorkItemPick[], truth: Truth) => {
  const labels = workItemLabels(truth);
  const edges = new Set<string>();
  const endpoints = new Set<string>();
  const items = new Set<string>();
  const unmapped = new Set<string>();
  const ambiguous = new Set<string>();
  for (const pick of picks) {
    if (!inScope(pick, truth)) {
      continue;
    }
    const { edge, endpoint, item, itemOutcome } = labels.assess(pick);
    edges.add(edge);
    endpoints.add(endpoint);
    if (item === undefined) {
      (itemOutcome === "ambiguous" ? ambiguous : unmapped).add(endpoint);
    } else {
      items.add(item);
    }
  }
  const resolvedItems = metrics(items, labels.goldItems);
  const predicted = items.size + unmapped.size + ambiguous.size;
  return {
    exactDirectedEdges: metrics(edges, labels.goldEdges),
    exactDirectedTargets: metrics(endpoints, labels.goldEndpoints),
    exactWorkItems: {
      ...workItemMetrics(
        resolvedItems.correct,
        predicted,
        labels.goldItems.size
      ),
      unmapped: unmapped.size,
      ambiguous: ambiguous.size,
    },
  };
};
