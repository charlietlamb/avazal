import { ROUND_STROKE, strokeGlyph } from "@/components/shell/stroke-glyph";

const STROKE = { ...ROUND_STROKE, strokeWidth: 1.3 } as const;

const SIZE = 14;

export const PeopleIcon = strokeGlyph(
  <>
    <circle cx="6" cy="5.5" r="2.5" {...STROKE} />
    <path
      d="M1.5 13.5a4.5 4.5 0 0 1 9 0M11 3.5a2.5 2.5 0 0 1 0 4.5M12.5 10a4.5 4.5 0 0 1 2 3.5"
      {...STROKE}
    />
  </>,
  SIZE
);

export const CaretDownIcon = strokeGlyph(
  <path d="m4 6 4 4 4-4" {...STROKE} strokeWidth={1.5} />,
  10
);

export const PlusIcon = strokeGlyph(
  <path d="M8 3.5v9M3.5 8h9" {...STROKE} strokeWidth={1.4} />,
  SIZE
);

export const MoveIcon = strokeGlyph(
  <path d="M3 8h10M9 4l4 4-4 4" {...STROKE} />,
  SIZE
);

export const BellOffIcon = strokeGlyph(
  <path
    d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3zM6.5 13.5a1.5 1.5 0 0 0 3 0M2.5 2.5l11 11"
    {...STROKE}
  />,
  SIZE
);
