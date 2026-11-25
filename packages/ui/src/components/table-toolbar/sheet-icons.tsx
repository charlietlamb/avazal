import type { ReactNode, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const glyph =
  (path: string, size: number, strokeWidth = 1.3) =>
  (props: IconProps): ReactNode => (
    <svg
      aria-hidden="true"
      className="shrink-0"
      height={size}
      viewBox="0 0 16 16"
      width={size}
      {...props}
    >
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={strokeWidth}
      />
    </svg>
  );

export const SearchGlyph = glyph(
  "M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM13.5 13.5l-3-3",
  14
);
export const PlusGlyph = glyph("M8 3v10M3 8h10", 14);
export const CaretRightGlyph = glyph("M6 3.5 10.5 8 6 12.5", 10, 2);
export const PaneUpGlyph = glyph("M8 13V3M4 7l4-4 4 4", 14, 1.4);
export const PaneDownGlyph = glyph("M8 3v10M4 9l4 4 4-4", 14, 1.4);
export const CloseGlyph = glyph("M4 4l8 8M12 4l-8 8", 14);
export const PencilGlyph = glyph(
  "m3 13 .7-2.8L10.5 3.4l2.1 2.1-6.8 6.8L3 13Z",
  12,
  1.4
);
export const MenuPencilGlyph = glyph(
  "m3 13 .7-2.8L10.5 3.4l2.1 2.1-6.8 6.8L3 13Z",
  14,
  1.4
);
export const CommentGlyph = glyph(
  "M8 2.5c3.3 0 5.5 2.1 5.5 4.8S11.3 12 8 12c-.8 0-1.5-.1-2.2-.3L3 13l.7-2.4C2.9 9.7 2.5 8.6 2.5 7.3 2.5 4.6 4.7 2.5 8 2.5Z",
  12,
  1.4
);
export const MoreGlyph = glyph("M3 8h.01M8 8h.01M13 8h.01", 14, 2.2);
export const PanelGlyph = glyph("M2.5 3.5h11v9h-11zM9.5 3.5v9", 14, 1.4);
export const LinkGlyph = glyph(
  "M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1",
  14,
  1.4
);
export const TitleLinkGlyph = glyph(
  "M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1",
  13,
  1.4
);
export const ArchiveGlyph = glyph(
  "M2.5 3.5h11v3h-11zM3.5 6.5v6h9v-6M6.5 9h3",
  14
);
export const ArrowGlyph = glyph("M5 11l6-6M6 5h5v5", 11, 1.6);
export const ToolSearchGlyph = glyph(
  "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10Zm3.6-1.4L14 14",
  14,
  1.4
);
export const FilterGlyph = glyph("M2.5 4h11M4.5 8h7M6.5 12h3", 14, 1.4);
export const DisplayGlyph = glyph(
  "M2.5 5h6M11.5 5h2M2.5 11h2M7.5 11h6M8.5 5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0M4.5 11a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0",
  14,
  1.4
);
export const ToolGroupGlyph = glyph(
  "M2.5 3.5h4.5v4H2.5zM9 3.5h4.5v4H9zM2.5 9.5h4.5v3H2.5zM9 9.5h4.5v3H9z",
  14,
  1.4
);
export const SortUpGlyph = glyph("M8 13V3M4 7l4-4 4 4", 11, 1.4);
export const ChipCloseGlyph = glyph("m4 4 8 8M12 4l-8 8", 10, 1.4);
export const SectionCaretGlyph = glyph("m4 6 4 4 4-4", 10, 1.6);
export const TickGlyph = glyph("M3.5 8.5 6.5 11.5 12.5 4.5", 10, 2);
export const PaneTickGlyph = glyph("M3.5 8.5 6.5 11.5 12.5 4.5", 12, 2);
export const HoverTickGlyph = glyph("M3.5 8.5 6.5 11.5 12.5 4.5", 9, 2);
export const OverdueGlyph = glyph(
  "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11ZM8 5v3.2l2 1.3",
  14,
  1.5
);
export const WeekGlyph = glyph(
  "M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v2.5M10.5 2v2.5",
  14,
  1.4
);
export const LaterGlyph = glyph(
  "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z",
  14,
  1.5
);
