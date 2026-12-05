import type { Glyph } from "@/ledger/components/icon/glyph";

export const searchGlyph: Glyph = {
  body: (
    <>
      <circle cx="7" cy="7" r="4.5" strokeWidth="1.5" />
      <path d="m10.5 10.5 3 3" strokeLinecap="round" strokeWidth="1.5" />
    </>
  ),
};

export const findGlyph: Glyph = {
  body: (
    <>
      <circle cx="7" cy="7" r="4.25" strokeWidth="1.4" />
      <path d="M10.2 10.2 13.5 13.5" strokeLinecap="round" strokeWidth="1.4" />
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

export const copyGlyph: Glyph = {
  body: (
    <>
      <rect height="8" rx="1.8" strokeWidth="1.4" width="8" x="5.5" y="5.5" />
      <path
        d="M10.5 3.6V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8A1.3 1.3 0 0 0 2.5 3.8v5.4a1.3 1.3 0 0 0 1.3 1.3h.2"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </>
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

export const copyUrlGlyph: Glyph = {
  body: (
    <>
      <rect height="8" rx="1.8" strokeWidth="1.4" width="8" x="5.5" y="5.5" />
      <path
        d="M10.5 3.5v-.3A1.7 1.7 0 0 0 8.8 1.5H4.2a1.7 1.7 0 0 0-1.7 1.7v4.6c0 .94.76 1.7 1.7 1.7h.3"
        strokeWidth="1.4"
      />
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
