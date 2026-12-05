import type { Glyph } from "@/ledger/components/icon/glyph";

export const refLinkGlyph: Glyph = {
  body: (
    <path
      d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8"
      strokeLinecap="round"
      strokeWidth="1.5"
    />
  ),
};

export const prMergedGlyph: Glyph = {
  body: (
    <>
      <circle cx="4.5" cy="3.5" r="1.5" strokeWidth="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <circle cx="11.5" cy="8" r="1.5" strokeWidth="1.5" />
      <path d="M4.5 5v6M4.5 5.5c0 2.5 2.5 2.5 5.5 2.5" strokeWidth="1.5" />
    </>
  ),
};

export const prOpenGlyph: Glyph = {
  body: (
    <>
      <circle cx="4.5" cy="3.5" r="1.5" strokeWidth="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <circle cx="11.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <path d="M4.5 5v6M11.5 11V6.5a2 2 0 0 0-2-2H7.5" strokeWidth="1.5" />
    </>
  ),
};

export const checkGlyph: Glyph = {
  body: (
    <path
      d="m3.5 8.5 3 3 6-7"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    />
  ),
};
