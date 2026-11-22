import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function ChevronIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={10}
      viewBox="0 0 24 24"
      width={10}
      {...props}
    >
      <path
        d="M6 9l6 6 6-6"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={14}
      viewBox="0 0 15 15"
      width={14}
      {...props}
    >
      <path
        d="M3 7.8L6 10.5L12 4.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
    </svg>
  );
}
