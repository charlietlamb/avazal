import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function RailCalendarIcon({
  day,
  ...props
}: IconProps & { readonly day: number }) {
  return (
    <svg
      aria-hidden="true"
      height="17"
      viewBox="0 0 16 16"
      width="17"
      {...props}
    >
      <rect
        fill="none"
        height="12.8"
        rx="3.2"
        stroke="currentColor"
        strokeWidth="1.2"
        width="12.8"
        x="1.6"
        y="1.6"
      />
      <path
        d="M1.6 4.8a3.2 3.2 0 0 1 3.2-3.2h6.4a3.2 3.2 0 0 1 3.2 3.2v.7H1.6Z"
        fill="currentColor"
      />
      <text
        fill="currentColor"
        fontSize="6.6"
        fontWeight="600"
        textAnchor="middle"
        x="8"
        y="12.4"
      >
        {day}
      </text>
    </svg>
  );
}

export function RailMailIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      fill="currentColor"
      height="14"
      viewBox="52 42 88 66"
      width="18"
      {...props}
    >
      <path d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" />
      <path d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" />
      <path d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2" />
      <path d="M72 74V48l24 18 24-18v26L96 92" />
      <path d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2" />
    </svg>
  );
}

export function RailMoonIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height="15"
      viewBox="0 0 16 16"
      width="15"
      {...props}
    >
      <path
        d="M13 9.6A5.5 5.5 0 0 1 6.4 3a5.5 5.5 0 1 0 6.6 6.6Z"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
    </svg>
  );
}
