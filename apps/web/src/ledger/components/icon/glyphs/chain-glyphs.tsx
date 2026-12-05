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

export const mergeGlyph: Glyph = {
  body: (
    <>
      <circle cx="4.5" cy="3.5" r="1.5" strokeWidth="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <circle cx="11.5" cy="8" r="1.5" strokeWidth="1.5" />
      <path d="M4.5 5v6M4.5 5.5c0 2.5 2.5 2.5 5.5 2.5" strokeWidth="1.5" />
    </>
  ),
};
