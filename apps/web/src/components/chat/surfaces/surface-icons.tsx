import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const glyph =
  (children: ReactNode, size = 14) =>
  (props: IconProps) => (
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

export const CaretDownIcon = glyph(
  <path d="m4 6 4 4 4-4" strokeWidth="1.6" {...STROKE} />,
  10
);

export const ListViewIcon = glyph(
  <path d="M3 4h10M3 8h10M3 12h10" strokeWidth="1.4" {...STROKE} />,
  12
);

export const GridViewIcon = glyph(
  <>
    <rect
      height="4.5"
      rx="1"
      strokeWidth="1.3"
      width="4.5"
      x="2.5"
      y="2.5"
      {...STROKE}
    />
    <rect
      height="4.5"
      rx="1"
      strokeWidth="1.3"
      width="4.5"
      x="9"
      y="2.5"
      {...STROKE}
    />
    <rect
      height="4.5"
      rx="1"
      strokeWidth="1.3"
      width="4.5"
      x="2.5"
      y="9"
      {...STROKE}
    />
    <rect
      height="4.5"
      rx="1"
      strokeWidth="1.3"
      width="4.5"
      x="9"
      y="9"
      {...STROKE}
    />
  </>,
  12
);

export const FileOutlineIcon = glyph(
  <path
    d="M9 2H4.5A1.5 1.5 0 0 0 3 3.5v9A1.5 1.5 0 0 0 4.5 14h7a1.5 1.5 0 0 0 1.5-1.5V6Z M9 2v4h4"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const HuddleIcon = glyph(
  <path
    d="M3 9.5V8a5 5 0 0 1 10 0v1.5M3 9.5h1.8v3.5H4a1 1 0 0 1-1-1Zm10 0h-1.8v3.5h.8a1 1 0 0 0 1-1Z"
    strokeWidth="1.3"
    {...STROKE}
  />
);

export const BookmarkLinkIcon = glyph(
  <path
    d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1"
    strokeWidth="1.4"
    {...STROKE}
  />,
  11
);

export const FolderIcon = glyph(
  <path
    d="M2.5 4.5a1 1 0 0 1 1-1h3l1.5 1.5h4.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1Z"
    strokeWidth="1.3"
    {...STROKE}
  />,
  11
);

export const PlusSmallIcon = glyph(
  <path d="M8 3.5v9M3.5 8h9" strokeWidth="1.4" {...STROKE} />,
  12
);

export const TickIcon = glyph(
  <path d="m3.5 8.5 3 3 6-7" strokeWidth="2" {...STROKE} />,
  10
);
