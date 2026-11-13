import type { SVGProps } from "react";

export function AgentsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      className="size-4.5"
      fill="none"
      viewBox="0 0 16 16"
      {...props}
    >
      <rect
        height="9.6"
        rx="3.2"
        stroke="currentColor"
        strokeWidth="1.2"
        width="12.8"
        x="1.6"
        y="4.8"
      />
      <path d="M8 4.8V2.6" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="8" cy="1.9" fill="currentColor" r="1.1" />
      <rect
        fill="currentColor"
        height="2.6"
        rx="0.8"
        width="1.6"
        x="4.8"
        y="8.3"
      />
      <rect
        fill="currentColor"
        height="2.6"
        rx="0.8"
        width="1.6"
        x="9.6"
        y="8.3"
      />
    </svg>
  );
}
