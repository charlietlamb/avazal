import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const GLYPH = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 1.3,
} as const;

export function ToastBellIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height="15"
      viewBox="0 0 16 16"
      width="15"
      {...props}
    >
      <path
        d="M4.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5l1 1.5h-9ZM6.8 13.5h2.4"
        {...GLYPH}
      />
    </svg>
  );
}

export function ToastAlertIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height="15"
      viewBox="0 0 16 16"
      width="15"
      {...props}
    >
      <circle cx="8" cy="8" r="5.75" {...GLYPH} />
      <path d="M8 5v3.5M8 10.8h.01" {...GLYPH} />
    </svg>
  );
}

export function ToastInfoIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height="15"
      viewBox="0 0 16 16"
      width="15"
      {...props}
    >
      <circle cx="8" cy="8" r="5.75" {...GLYPH} />
      <path d="M8 7.5V11M8 5.2h.01" {...GLYPH} />
    </svg>
  );
}

export function ToastCloseIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height="10"
      viewBox="0 0 24 24"
      width="10"
      {...props}
    >
      <path
        d="M18 6 6 18M6 6l12 12"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.5"
      />
    </svg>
  );
}
