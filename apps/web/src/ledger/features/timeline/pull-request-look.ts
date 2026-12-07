import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  closedPullRequestGlyph,
  draftPullRequestGlyph,
  mergedPullRequestGlyph,
  pullRequestGlyph,
} from "@/ledger/components/icon/glyphs/chain-glyphs";
import type { PullRequestStatus } from "@/ledger/features/timeline/pull-request-history";

interface PullRequestLook {
  readonly glyph: Glyph;
  readonly label: string;
  readonly tone: string;
}

export const PULL_REQUEST_LOOK: Readonly<
  Record<PullRequestStatus, PullRequestLook>
> = {
  open: { label: "Open", glyph: pullRequestGlyph, tone: "text-success" },
  draft: {
    label: "Draft",
    glyph: draftPullRequestGlyph,
    tone: "text-ink-subtle",
  },
  merged: {
    label: "Merged",
    glyph: mergedPullRequestGlyph,
    tone: "text-ink-secondary",
  },
  closed: {
    label: "Closed",
    glyph: closedPullRequestGlyph,
    tone: "text-destructive",
  },
};
