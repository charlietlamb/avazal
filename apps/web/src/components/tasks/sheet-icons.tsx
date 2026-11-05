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
export const FilterGlyph = glyph("M2.5 4.5h11M4.5 8h7M6.5 11.5h3", 14);
export const SortGlyph = glyph(
  "M5 3v10M5 13l-2.5-2.5M5 13l2.5-2.5M11 13V3M11 3 8.5 5.5M11 3l2.5 2.5",
  14
);
export const GroupGlyph = glyph("M2.5 4h11v3h-11zM2.5 9h11v3h-11z", 14);
export const PlusGlyph = glyph("M8 3v10M3 8h10", 14);
export const SmallPlusGlyph = glyph("M8 3v10M3 8h10", 12);
export const CaretRightGlyph = glyph("M6 3.5 10.5 8 6 12.5", 10, 2);
export const CaretDownGlyph = glyph("M3.5 6 8 10.5 12.5 6", 10, 2);
export const PaneUpGlyph = glyph("M3.5 10 8 5.5 12.5 10", 14);
export const PaneDownGlyph = glyph("M3.5 6 8 10.5 12.5 6", 14);
export const OutGlyph = glyph("M5 11l6-6M6 5h5v5", 16);
export const SmallOutGlyph = glyph("M5 11l6-6M6 5h5v5", 13);
export const CloseGlyph = glyph("M4 4l8 8M12 4l-8 8", 14);
export const SmallCloseGlyph = glyph("M4 4l8 8M12 4l-8 8", 12);
export const PencilGlyph = glyph("M10.5 3.5l2 2L6 12l-2.6.6L4 10l6.5-6.5Z", 13);
export const ListGlyph = glyph(
  "M6.5 4.5h6.5M6.5 8h6.5M6.5 11.5h6.5M3 4.5h.01M3 8h.01M3 11.5h.01",
  20
);
export const AlertGlyph = glyph(
  "M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8 5.5v3M8 10.5h.01",
  20
);
export const LargeFilterGlyph = glyph("M2.5 4.5h11M4.5 8h7M6.5 11.5h3", 20);
export const LockGlyph = glyph(
  "M4.5 7.5h7v5h-7zM6 7.5V5.5a2 2 0 0 1 4 0v2",
  12
);
export const TickGlyph = glyph("M3.5 8.5 6.5 11.5 12.5 4.5", 10, 2);
export const PaneTickGlyph = glyph("M3.5 8.5 6.5 11.5 12.5 4.5", 12, 2);
export const HoverTickGlyph = glyph("M3.5 8.5 6.5 11.5 12.5 4.5", 9, 2);
