import type { Glyph } from "@/ledger/components/icon/glyph";

export const reviewGlyph: Glyph = {
  body: (
    <path
      d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const pushGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="2.4" strokeWidth="1.4" />
      <path d="M1.5 8h4.1M10.4 8h4.1" strokeLinecap="round" strokeWidth="1.4" />
    </>
  ),
};

export const checksGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="5.5" strokeWidth="1.4" />
      <path
        d="m5.8 8.2 1.6 1.6 3-3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.4"
      />
    </>
  ),
};

export const deployGlyph: Glyph = {
  body: (
    <path
      d="M8 2.5c2 1.5 3 3.5 3 6l-1.5 2h-3L5 8.5c0-2.5 1-4.5 3-6zM6.5 12.5 8 14l1.5-1.5"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const issueGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="5.5" strokeWidth="1.4" />
      <circle cx="8" cy="8" fill="currentColor" r="1.2" stroke="none" />
    </>
  ),
};
