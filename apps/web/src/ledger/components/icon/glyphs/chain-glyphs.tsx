import type { Glyph } from "@/ledger/components/icon/glyph";

export const pullRequestGlyph: Glyph = {
  body: (
    <>
      <circle cx="4.5" cy="3.5" r="1.5" strokeWidth="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <circle cx="11.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <path d="M4.5 5v6M11.5 11V6.5a2 2 0 0 0-2-2H7.5" strokeWidth="1.5" />
    </>
  ),
};

const branchGlyph = (tip: number, path: string): Glyph => ({
  body: (
    <>
      <circle cx="4.5" cy="3.5" r="1.6" strokeWidth="1.5" />
      <circle cx="4.5" cy="12.5" r="1.6" strokeWidth="1.5" />
      <circle cx="11.5" cy={tip} r="1.6" strokeWidth="1.5" />
      <path d={path} strokeWidth="1.5" />
    </>
  ),
});

export const mergedPullRequestGlyph = branchGlyph(
  9,
  "M4.5 5.1v5.8M4.5 5.4c0 2.2 2 3.6 5.4 3.6"
);

export const draftPullRequestGlyph = branchGlyph(
  12.5,
  "M4.5 5.1v5.8M11.5 10.9V9.6M11.5 7.6V6.4M11.5 4.4V3.4"
);

export const closedPullRequestGlyph = branchGlyph(
  12.5,
  "M4.5 5.1v5.8M11.5 10.9V7.5M9.6 2.4l3.8 3.8M13.4 2.4 9.6 6.2"
);

export const closedIssueGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="5.5" strokeWidth="1.4" />
      <path
        d="m5.6 8.1 1.6 1.6 3.2-3.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.4"
      />
    </>
  ),
};

export const notPlannedIssueGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="5.5" strokeWidth="1.4" />
      <path d="m4.2 11.8 7.6-7.6" strokeWidth="1.4" />
    </>
  ),
};
