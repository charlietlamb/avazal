import {
  GITHUB_FAMILY_ACTIONS,
  type GithubActionFamily,
  type GithubScope,
} from "@avazal/ledger/schema/github-scope";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  checksGlyph,
  deployGlyph,
  issueGlyph,
  pushGlyph,
  reviewGlyph,
} from "@/ledger/components/icon/glyphs/activity-glyphs";
import { pullRequestGlyph } from "@/ledger/components/icon/glyphs/chain-glyphs";

export type GitHubFamily = GithubActionFamily | "pushes";

export interface FamilyInfo {
  readonly glyph: Glyph;
  readonly key: GitHubFamily;
  readonly label: string;
}

export const FAMILIES: readonly FamilyInfo[] = [
  { key: "pulls", label: "Pull requests", glyph: pullRequestGlyph },
  { key: "reviews", label: "Reviews", glyph: reviewGlyph },
  { key: "pushes", label: "Pushes", glyph: pushGlyph },
  { key: "checks", label: "Checks", glyph: checksGlyph },
  { key: "deployments", label: "Deployments", glyph: deployGlyph },
  { key: "issues", label: "Issues and comments", glyph: issueGlyph },
];

export const ACTION_LABELS: {
  readonly [F in GithubActionFamily]: Readonly<
    Record<(typeof GITHUB_FAMILY_ACTIONS)[F][number], string>
  >;
} = {
  pulls: {
    opened: "Opened",
    pushed: "New commits",
    ready: "Ready for review",
    review_requested: "Review requested",
    merged: "Merged",
    closed: "Closed",
    reopened: "Reopened",
    edited: "Edited",
  },
  reviews: {
    approved: "Approved",
    changes_requested: "Changes requested",
    commented: "Commented",
  },
  checks: { failed: "Failed", cancelled: "Cancelled", passed: "Passed" },
  deployments: {
    created: "Created",
    succeeded: "Succeeded",
    failed: "Failed",
    progress: "In progress",
  },
  issues: {
    opened: "Opened",
    closed: "Closed",
    reopened: "Reopened",
    labeled: "Labeled",
    assigned: "Assigned",
    commented: "Commented",
  },
};

const plural = (count: number, noun: string) =>
  `${count} ${noun}${count === 1 ? "" : "es"}`;

export const familySummary = (scope: GithubScope, family: GitHubFamily) => {
  if (!scope[family].enabled) {
    return "Off";
  }
  if (family === "pushes") {
    return plural(scope.pushes.branches.length, "branch");
  }
  const chosen = scope[family].actions.length;
  const all = GITHUB_FAMILY_ACTIONS[family].length;
  if (family === "checks" && scope.checks.actions.join() === "failed") {
    return "Failures only";
  }
  return chosen === all ? "All" : `${chosen} of ${all}`;
};

export const enabledFamilies = (scope: GithubScope) =>
  FAMILIES.filter(({ key }) => scope[key].enabled).length;
