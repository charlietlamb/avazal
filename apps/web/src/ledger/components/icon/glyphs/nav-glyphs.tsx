import type { Glyph } from "@/ledger/components/icon/glyph";

export const inboxGlyph: Glyph = {
  body: (
    <path
      d="M2 9.2 3.7 3.6a1 1 0 0 1 1-.7h6.6a1 1 0 0 1 1 .7L14 9.2V12a1.2 1.2 0 0 1-1.2 1.2H3.2A1.2 1.2 0 0 1 2 12V9.2Zm0 0h3.3l.9 1.6h3.6l.9-1.6H14"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const logGlyph: Glyph = {
  body: (
    <path
      d="M1.5 8h3l2-5 3 10 2-5h3"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const chainsGlyph: Glyph = {
  body: (
    <path
      d="M7 9.3a2.4 2.4 0 0 0 3.4 0l2.2-2.2a2.4 2.4 0 0 0-3.4-3.4l-.8.8M9 6.7a2.4 2.4 0 0 0-3.4 0L3.4 8.9a2.4 2.4 0 0 0 3.4 3.4l.8-.8"
      strokeLinecap="round"
      strokeWidth="1.4"
    />
  ),
};

export const peopleGlyph: Glyph = {
  body: (
    <>
      <circle cx="6" cy="5.5" r="2.3" strokeWidth="1.4" />
      <path
        d="M1.8 13c.6-2.2 2.2-3.3 4.2-3.3s3.6 1.1 4.2 3.3M10.6 3.4a2.3 2.3 0 0 1 0 4.3M12 9.9c1.2.5 1.9 1.5 2.2 3.1"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </>
  ),
};

export const overviewGlyph: Glyph = {
  body: (
    <path
      d="M3 13.5V8.5M6.3 13.5V3M9.7 13.5V6M13 13.5V10"
      strokeLinecap="round"
      strokeWidth="1.4"
    />
  ),
};

export const organizationsGlyph: Glyph = {
  body: (
    <path
      d="M2.5 13.5h11M3.7 13.5V3.2a.7.7 0 0 1 .7-.7h4.4a.7.7 0 0 1 .7.7v10.3M9.5 6.5h2.1a.7.7 0 0 1 .7.7v6.3M6 5.2h1.2M6 7.8h1.2M6 10.4h1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const triggersGlyph: Glyph = {
  body: (
    <path
      d="M9 1.8 3.6 9h4.1l-.7 5.2L12.4 7H8.3L9 1.8Z"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const sourcesGlyph: Glyph = {
  body: (
    <path
      d="M6 1.8v3M10 1.8v3M4 4.8h8v2.6a4 4 0 0 1-8 0V4.8ZM8 11.4v2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const settingsGlyph: Glyph = {
  viewBox: "0 0 24 24",
  body: (
    <>
      <path
        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="3" strokeWidth="2" />
    </>
  ),
};

export const profileGlyph: Glyph = {
  body: (
    <>
      <circle cx="8" cy="5.6" r="2.6" strokeWidth="1.4" />
      <path
        d="M3 13.6c.7-2.4 2.6-3.7 5-3.7s4.3 1.3 5 3.7"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </>
  ),
};

export const sessionsGlyph: Glyph = {
  body: (
    <>
      <rect height="7.2" rx="1" strokeWidth="1.4" width="10" x="3" y="3" />
      <path d="M1.8 13h12.4" strokeLinecap="round" strokeWidth="1.4" />
    </>
  ),
};

export const signOutGlyph: Glyph = {
  body: (
    <path
      d="M6.5 2.5H4a1.5 1.5 0 0 0-1.5 1.5v8A1.5 1.5 0 0 0 4 13.5h2.5M10.5 5l3 3-3 3M13.5 8H6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
    />
  ),
};

export const generalGlyph: Glyph = {
  body: (
    <>
      <path
        d="M2.5 5h6M12.5 5h1M2.5 11h1M7.5 11h6"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
      <circle cx="10.5" cy="5" r="1.7" strokeWidth="1.4" />
      <circle cx="5.5" cy="11" r="1.7" strokeWidth="1.4" />
    </>
  ),
};

export const directoryGlyph: Glyph = {
  body: (
    <>
      <rect height="9.6" rx="2" strokeWidth="1.4" width="12" x="2" y="3.2" />
      <circle cx="6" cy="7.2" r="1.4" strokeWidth="1.3" />
      <path
        d="M4 10.6c.4-.8 1.1-1.2 2-1.2s1.6.4 2 1.2M9.8 6.8h2.4M9.8 9.4h1.6"
        strokeLinecap="round"
        strokeWidth="1.3"
      />
    </>
  ),
};

export const keyGlyph: Glyph = {
  body: (
    <>
      <circle cx="5.4" cy="10.6" r="2.6" strokeWidth="1.4" />
      <path
        d="M7.3 8.7 13 3M11.2 4.8l1.6 1.6M9.6 6.4l1.3 1.3"
        strokeLinecap="round"
        strokeWidth="1.4"
      />
    </>
  ),
};

export const dataGlyph: Glyph = {
  body: (
    <>
      <ellipse cx="8" cy="4" rx="5" ry="1.8" strokeWidth="1.4" />
      <path
        d="M3 4v8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8V4M3 8c0 1 2.2 1.8 5 1.8s5-.8 5-1.8"
        strokeWidth="1.4"
      />
    </>
  ),
};
