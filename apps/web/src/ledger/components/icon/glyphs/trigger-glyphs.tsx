import type { Glyph } from "@/ledger/components/icon/glyph";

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

export const alertGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="6.2" strokeWidth="1.4" />
      <path d="M8 4.9v3.5" strokeLinecap="round" strokeWidth="1.5" />
      <circle cx="8" cy="10.9" fill="currentColor" r="0.85" stroke="none" />
    </>
  ),
};
