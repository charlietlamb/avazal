import type { ReactNode, SVGProps } from "react";

export type GlyphProps = SVGProps<SVGSVGElement>;

export const ROUND_STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const strokeGlyph =
  (children: ReactNode, size = 15) =>
  (props: GlyphProps) => (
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
