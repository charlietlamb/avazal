import type { Glyph } from "@/ledger/components/icon/glyph";

export const searchGlyph: Glyph = {
  body: (
    <>
      <circle cx="7" cy="7" r="4.5" strokeWidth="1.5" />
      <path d="m10.5 10.5 3 3" strokeLinecap="round" strokeWidth="1.5" />
    </>
  ),
};

export const sidebarGlyph: Glyph = {
  body: (
    <>
      <rect height="10" rx="2" strokeWidth="1.3" width="12" x="2" y="3" />
      <path d="M6 3v10" strokeWidth="1.3" />
    </>
  ),
};

export const chevronDownGlyph: Glyph = {
  body: (
    <path
      d="m4.5 6.5 3.5 3.5 3.5-3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
    />
  ),
};

export const chevronUpGlyph: Glyph = {
  body: (
    <path
      d="m4.5 9.5 3.5-3.5 3.5 3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
    />
  ),
};

export const expandGlyph: Glyph = {
  body: (
    <path
      d="M9.5 3H13v3.5M13 3 8.5 7.5M6.5 13H3V9.5M3 13l4.5-4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  ),
};

export const chevronRightGlyph: Glyph = {
  body: (
    <path
      d="m6 4 4 4-4 4"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.6"
    />
  ),
};

export const backGlyph: Glyph = {
  body: (
    <path
      d="M10 3.5 5.5 8l4.5 4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  ),
};

export const plusGlyph: Glyph = {
  body: <path d="M8 3.5v9M3.5 8h9" strokeLinecap="round" strokeWidth="1.6" />,
};

export const dashGlyph: Glyph = {
  body: <path d="M4.5 8h7" strokeLinecap="round" strokeWidth="2" />,
};

export const closeGlyph: Glyph = {
  body: <path d="m4 4 8 8M12 4l-8 8" strokeLinecap="round" strokeWidth="1.5" />,
};

export const moreGlyph: Glyph = {
  body: (
    <g fill="currentColor" stroke="none">
      <circle cx="3.5" cy="8" r="1.1" />
      <circle cx="8" cy="8" r="1.1" />
      <circle cx="12.5" cy="8" r="1.1" />
    </g>
  ),
};

export const arrowRightGlyph: Glyph = {
  body: (
    <path
      d="M3 8h10M9.5 4.5 13 8l-3.5 3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  ),
};

export const externalGlyph: Glyph = {
  body: (
    <path
      d="M5 11 11 5M6 5h5v5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  ),
};

export const copyGlyph: Glyph = {
  body: (
    <path
      d="M5.5 5.5V4a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 13.5 4v5a1.5 1.5 0 0 1-1.5 1.5h-1.5M4 5.5h5A1.5 1.5 0 0 1 10.5 7v5A1.5 1.5 0 0 1 9 13.5H4A1.5 1.5 0 0 1 2.5 12V7A1.5 1.5 0 0 1 4 5.5Z"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  ),
};

export const mailGlyph: Glyph = {
  body: (
    <>
      <rect height="9" rx="1.8" strokeWidth="1.5" width="12" x="2" y="3.5" />
      <path d="m2.8 4.6 5.2 4 5.2-4" strokeLinejoin="round" strokeWidth="1.5" />
    </>
  ),
};

export const listGlyph: Glyph = {
  body: (
    <path
      d="M3 4.5h10M3 8h10M3 11.5h10"
      strokeLinecap="round"
      strokeWidth="1.4"
    />
  ),
};

export const gridGlyph: Glyph = {
  body: (
    <>
      <rect height="4.5" rx="1" strokeWidth="1.3" width="4.5" x="2.5" y="2.5" />
      <rect height="4.5" rx="1" strokeWidth="1.3" width="4.5" x="9" y="2.5" />
      <rect height="4.5" rx="1" strokeWidth="1.3" width="4.5" x="2.5" y="9" />
      <rect height="4.5" rx="1" strokeWidth="1.3" width="4.5" x="9" y="9" />
    </>
  ),
};
