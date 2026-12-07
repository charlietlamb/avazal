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

interface GithubLook {
  readonly glyph: Glyph;
  readonly label: string;
  readonly tone: string;
}

export const GITHUB_STATE: Readonly<Record<GithubState, GithubLook>> = {
  "pr-open": { glyph: pullRequestGlyph, label: "Open", tone: "text-success" },
  "pr-draft": {
    glyph: draftPullRequestGlyph,
    label: "Draft",
    tone: "text-ink-subtle",
  },
  "pr-merged": {
    glyph: mergedPullRequestGlyph,
    label: "Merged",
    tone: "text-ink-secondary",
  },
  "pr-closed": {
    glyph: closedPullRequestGlyph,
    label: "Closed",
    tone: "text-destructive",
  },
  "issue-open": { glyph: issueGlyph, label: "Open", tone: "text-success" },
  "issue-closed": {
    glyph: closedIssueGlyph,
    label: "Closed",
    tone: "text-ink-secondary",
  },
  "issue-not-planned": {
    glyph: notPlannedIssueGlyph,
    label: "Not planned",
    tone: "text-ink-subtle",
  },
};

export const isGithubState = (state: string): state is GithubState =>
  Object.hasOwn(GITHUB_STATE, state);
