import type { Glyph } from "@/ledger/components/icon/glyph";

export const apiKeyGlyph: Glyph = {
  body: (
    <>
      <circle cx="5.4" cy="10.6" r="2.6" strokeWidth="1.5" />
      <path
        d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6"
        strokeLinecap="round"
        strokeWidth="1.5"
      />
    </>
  ),
};

export const eventsAccessGlyph: Glyph = {
  body: (
    <path
      d="M1.8 8h2.6l1.9-4.6 3.4 9.2 1.9-4.6h2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const triggersAccessGlyph: Glyph = {
  body: (
    <path
      d="M9.2 1.8 3.4 9h4.2l-.8 5.2L12.6 7H8.4l.8-5.2Z"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};
