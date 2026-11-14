import type { SVGProps } from "react";

export function AgentsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      className="size-4.5"
      fill="none"
      viewBox="0 0 24 24"
      {...props}
    >
      <path
        d="M6 3.5h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3zM7.1 8.4l3.4 3.1-3.4 3.1 1.1 1.2 4.7-4.3-4.7-4.3zM12.5 15.2v1.6h4.5v-1.6z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}
