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

export const repoGlyph: Glyph = {
  body: (
    <path
      d="M4 13.2V3.6a1.4 1.4 0 0 1 1.4-1.4H12v8.6H5.4A1.4 1.4 0 0 0 4 12.2a1.4 1.4 0 0 0 1.4 1.4H12"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const calendarGlyph: Glyph = {
  body: (
    <>
      <rect
        height="10.6"
        rx="2"
        strokeWidth="1.4"
        width="11.6"
        x="2.2"
        y="3.2"
      />
      <path
        d="M2.2 6.6h11.6M5.4 1.8v2.6M10.6 1.8v2.6"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </>
  ),
};
