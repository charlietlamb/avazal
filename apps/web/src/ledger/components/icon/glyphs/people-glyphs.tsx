import type { Glyph } from "@/ledger/components/icon/glyph";

export const pullRequestGlyph: Glyph = {
  body: (
    <>
      <circle cx="4.5" cy="3.5" r="1.5" strokeWidth="1.5" />
      <circle cx="4.5" cy="12.5" r="1.5" strokeWidth="1.5" />
      <circle cx="11.5" cy="8" r="1.5" strokeWidth="1.5" />
      <path d="M4.5 5v6M4.5 5.5c0 2.5 2.5 2.5 5.5 2.5" strokeWidth="1.5" />
    </>
  ),
};

export const ticketGlyph: Glyph = {
  body: (
    <path
      d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8"
      strokeLinecap="round"
      strokeWidth="1.5"
    />
  ),
};
