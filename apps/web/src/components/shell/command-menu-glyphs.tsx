import type { ReactNode, SVGProps } from "react";

type GlyphProps = SVGProps<SVGSVGElement>;

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const glyph = (children: ReactNode) => (props: GlyphProps) => (
  <svg aria-hidden="true" height={15} viewBox="0 0 16 16" width={15} {...props}>
    {children}
  </svg>
);

export const MenuSearchGlyph = glyph(
  <>
    <circle cx="7" cy="7" r="4.5" strokeWidth="1.4" {...STROKE} />
    <path d="M10.5 10.5 13.5 13.5" strokeWidth="1.4" {...STROKE} />
  </>
);

export const MenuChannelGlyph = glyph(
  <path
    d="M6.25 2.5 5 13.5M11 2.5 9.75 13.5M2.75 6h11M2.25 10h11"
    strokeWidth="1.4"
    {...STROKE}
  />
);

export const MenuMailGlyph = glyph(
  <>
    <rect
      height="9"
      rx="1.75"
      strokeWidth="1.3"
      width="12"
      x="2"
      y="3.5"
      {...STROKE}
    />
    <path d="m2.75 4.5 5.25 4 5.25-4" strokeWidth="1.3" {...STROKE} />
  </>
);

export const MenuActivityGlyph = glyph(
  <path
    d="M4 11V7.5a4 4 0 0 1 8 0V11l1 1.5H3zM6.5 13.5a1.5 1.5 0 0 0 3 0"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const MenuThreadsGlyph = glyph(
  <path d="M3 4.5h8M3 8h10M3 11.5h6" strokeWidth="1.4" {...STROKE} />
);

export const MenuLaterGlyph = glyph(
  <path d="M4.5 2.5h7v11L8 11l-3.5 2.5z" strokeWidth="1.3" {...STROKE} />
);

export const MenuComposeGlyph = glyph(
  <path d="M3 13l1-3.5L10.5 3l2.5 2.5L6.5 12z" strokeWidth="1.3" {...STROKE} />
);

export const MenuGroupGlyph = glyph(
  <>
    <circle cx="6" cy="5.5" r="2.25" strokeWidth="1.3" {...STROKE} />
    <path
      d="M2 13c.4-2.2 2-3.5 4-3.5s3.6 1.3 4 3.5M10.5 3.5a2.25 2.25 0 0 1 0 4.25M12 9.75c1 .5 1.75 1.6 2 3.25"
      strokeWidth="1.3"
      {...STROKE}
    />
  </>
);
