import type { Glyph } from "@/ledger/components/icon/glyph";
import { issueGlyph } from "@/ledger/components/icon/glyphs/activity-glyphs";
import {
  closedIssueGlyph,
  closedPullRequestGlyph,
  draftPullRequestGlyph,
  mergedPullRequestGlyph,
  notPlannedIssueGlyph,
  pullRequestGlyph,
} from "@/ledger/components/icon/glyphs/chain-glyphs";

export type PullRequestStatus = "open" | "draft" | "merged" | "closed";

type IssueStatus = "open" | "closed" | "not-planned";

export type GithubState = `pr-${PullRequestStatus}` | `issue-${IssueStatus}`;

export const GITHUB_STATE: Readonly<
  Record<GithubState, { readonly glyph: Glyph; readonly tone: string }>
> = {
  "pr-open": { glyph: pullRequestGlyph, tone: "text-success" },
  "pr-draft": { glyph: draftPullRequestGlyph, tone: "text-ink-subtle" },
  "pr-merged": { glyph: mergedPullRequestGlyph, tone: "text-ink-secondary" },
  "pr-closed": { glyph: closedPullRequestGlyph, tone: "text-destructive" },
  "issue-open": { glyph: issueGlyph, tone: "text-success" },
  "issue-closed": { glyph: closedIssueGlyph, tone: "text-ink-secondary" },
  "issue-not-planned": { glyph: notPlannedIssueGlyph, tone: "text-ink-subtle" },
};

export const isGithubState = (state: string): state is GithubState =>
  Object.hasOwn(GITHUB_STATE, state);
