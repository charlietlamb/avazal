import type { Glyph } from "@/ledger/components/icon/glyph";

export const clockGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="5.75" strokeWidth="1.3" />
      <path
        d="M8 5.2v3l1.9 1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
    </>
  ),
};

export const doneGlyph: Glyph = {
  body: (
    <path
      d="m3.6 8.4 2.9 2.9 5.9-6.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  ),
};

export const unlinkGlyph: Glyph = {
  body: (
    <path
      d="M9.5 4.2l.6-.6a2.4 2.4 0 0 1 3.4 3.4l-.6.6M6.5 11.8l-.6.6a2.4 2.4 0 0 1-3.4-3.4l.6-.6M2.5 2.5l11 11"
      strokeLinecap="round"
      strokeWidth="1.6"
    />
  ),
};

export const targetGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="8" r="5.5" strokeWidth="1.4" />
      <circle cx="8" cy="8" fill="currentColor" r="1.6" stroke="none" />
    </>
  ),
};

export const activityGlyph: Glyph = {
  body: (
    <>
      <circle cx="4" cy="3.8" r="1.6" strokeWidth="1.4" />
      <circle cx="4" cy="12.2" r="1.6" strokeWidth="1.4" />
      <path
        d="M4 5.4v5.2M7.5 3.8h6M7.5 8h4M7.5 12.2h6"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </>
  ),
};

export const threadGlyph: Glyph = {
  body: (
    <path
      d="M8 2.4a5.6 5.6 0 0 0-4.9 8.3l-.7 2.9 2.9-.7A5.6 5.6 0 1 0 8 2.4Z"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const filesGlyph: Glyph = {
  body: (
    <path
      d="M10.8 5.2 6.3 9.7a1.3 1.3 0 0 0 1.9 1.9l4.6-4.6a2.7 2.7 0 0 0-3.8-3.8L4.3 7.9a4 4 0 0 0 5.7 5.7l3.3-3.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const tuneGlyph: Glyph = {
  body: (
    <>
      <path
        d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7"
        strokeLinecap="round"
        strokeWidth="1.3"
      />
      <circle cx="10.5" cy="4.5" r="1.5" strokeWidth="1.3" />
      <circle cx="5.5" cy="11.5" r="1.5" strokeWidth="1.3" />
    </>
  ),
};
