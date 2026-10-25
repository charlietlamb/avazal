import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const icon =
  (paths: readonly string[], size = 14) =>
  (props: IconProps) => (
    <svg
      aria-hidden="true"
      height={size}
      viewBox="0 0 16 16"
      width={size}
      {...props}
    >
      {paths.map((d) => (
        <path d={d} key={d} {...STROKE} />
      ))}
    </svg>
  );

export const ClockIcon = icon([
  "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z",
  "M8 5v3.2l2 1.3",
]);

export const PaletteIcon = icon([
  "M8 2.5a5.5 5.5 0 1 0 0 11c.8 0 1.2-.6 1-1.3-.3-.9.3-1.7 1.2-1.7h1.3a2 2 0 0 0 2-2A5.6 5.6 0 0 0 8 2.5Z",
]);

export const MessageIcon = icon(
  [
    "M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v5a1.5 1.5 0 0 1-1.5 1.5H7l-3 2.5V11a1 1 0 0 1-1-1z",
  ],
  13
);

export const SmileIcon = icon(
  [
    "M8 2.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z",
    "M6 9.5a2.5 2.5 0 0 0 4 0",
    "M6.2 6.6h.01M9.8 6.6h.01",
  ],
  13
);

export const EditIcon = icon(["M10.5 3 13 5.5 6 12.5H3.5V10z"], 13);

export const MailIcon = icon([
  "M4 3.5h8A1.5 1.5 0 0 1 13.5 5v6a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 11V5A1.5 1.5 0 0 1 4 3.5Z",
  "m3 4.5 5 4 5-4",
]);

export const FieldIcon = icon(["M3.5 5h9M3.5 8h9M3.5 11h5"]);

export const BellIcon = icon([
  "M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3z",
  "M6.5 13.5a1.5 1.5 0 0 0 3 0",
]);

export const MoonIcon = icon([
  "M13 9.5A5.5 5.5 0 1 1 6.5 3a4.5 4.5 0 0 0 6.5 6.5z",
]);

export const PersonIcon = icon([
  "M8 3a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5Z",
  "M3.5 13.5a4.5 4.5 0 0 1 9 0",
]);
