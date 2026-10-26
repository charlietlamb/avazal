import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const ROUND = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const glyph = (children: ReactNode, size: number) => (props: IconProps) => (
  <svg
    aria-hidden="true"
    height={size}
    viewBox="0 0 16 16"
    width={size}
    {...props}
  >
    {children}
  </svg>
);

export const BellMark = glyph(
  <path
    d="M4.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5l1 1.5h-9ZM6.8 13.5h2.4"
    strokeWidth="1.3"
    {...ROUND}
  />,
  14
);

export const HashMark = glyph(
  <path
    d="M6.25 2.5 5 13.5M11 2.5 9.75 13.5M2.75 6h11M2.25 10h11"
    strokeWidth="1.3"
    {...ROUND}
  />,
  14
);

export const EnvelopeMark = glyph(
  <>
    <rect
      fill="none"
      height="9"
      rx="1.75"
      stroke="currentColor"
      strokeWidth="1.3"
      width="12"
      x="2"
      y="3.5"
    />
    <path
      d="m2.75 4.5 5.25 4 5.25-4"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.3"
    />
  </>,
  14
);

export const BackGlyph = glyph(
  <path d="M10 3.5 5.5 8l4.5 4.5" strokeWidth="1.4" {...ROUND} />,
  14
);

export const ForwardGlyph = glyph(
  <path d="M6 3.5l4.5 4.5L6 12.5" strokeWidth="1.4" {...ROUND} />,
  14
);

export const DownloadGlyph = glyph(
  <path d="M8 2.5v7.5M5 7l3 3 3-3M3 12.5h10" strokeWidth="1.4" {...ROUND} />,
  14
);

export const FindGlyph = glyph(
  <>
    <circle
      cx="7"
      cy="7"
      fill="none"
      r="4.5"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <path d="M10.5 10.5 13.5 13.5" strokeWidth="1.4" {...ROUND} />
  </>,
  14
);

const panelGlyph = (divider: string) =>
  glyph(
    <>
      <rect
        fill="none"
        height="10"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.3"
        width="12"
        x="2"
        y="3"
      />
      <path d={divider} fill="none" stroke="currentColor" strokeWidth="1.3" />
    </>,
    15
  );

export const PaneGlyph = panelGlyph("M10 3v10");

export const SidebarGlyph = panelGlyph("M6 3v10");
