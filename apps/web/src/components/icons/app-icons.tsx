import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const frame = (props: IconProps) => ({
  height: 14,
  viewBox: "0 0 24 24",
  width: 14,
  ...props,
});

export function AppleIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
        fill="currentColor"
      />
    </svg>
  );
}

export function ComposeIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M11 3.5H6A2.5 2.5 0 0 0 3.5 6v12A2.5 2.5 0 0 0 6 20.5h12a2.5 2.5 0 0 0 2.5-2.5v-5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
      <path
        d="M18.2 2.4a2 2 0 0 1 2.9 0l.5.5a2 2 0 0 1 0 2.9l-8.3 8.3a2 2 0 0 1-.9.5l-3.1.8a.6.6 0 0 1-.7-.7l.8-3.1a2 2 0 0 1 .5-.9z"
        fill="currentColor"
      />
    </svg>
  );
}

export function InboxIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM5.5 6.5v6h3.8l1.4 2h2.6l1.4-2h3.8v-6z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M6 4.5h12a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3zM6.5 10.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1z"
        fill="currentColor"
        fillRule="evenodd"
      />
      <path
        d="M8 2.5v3M16 2.5v3"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

export function DraftsIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M7 2.5h6.6a1 1 0 0 1 .7.3l5.4 5.4a1 1 0 0 1 .3.7V19a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 19V5A2.5 2.5 0 0 1 7 2.5zM8.5 12.2v1.6h7v-1.6zM8.5 16.2v1.6h4.5v-1.6z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

export function ScheduledIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 1 1 0-19zM11.2 7v5.5l3.6 2.2.8-1.4-2.8-1.7V7z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

export function SentIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M21.2 2.8a.8.8 0 0 0-.9-.2L3.1 9.4a.8.8 0 0 0 0 1.5l6.6 2.6 7.1-6.3-6.3 7.1 2.6 6.6a.8.8 0 0 0 1.5 0l6.8-17.2a.8.8 0 0 0-.2-.9z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <circle
        cx="11"
        cy="11"
        fill="none"
        r="7"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <path
        d="m20 20-3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame(props)}>
      <path
        d="M12 5v14M5 12h14"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg aria-hidden="true" {...frame({ height: 10, width: 10, ...props })}>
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

export function DoneIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      {...frame({ height: 12, viewBox: "0 0 16 16", width: 12, ...props })}
    >
      <path
        d="M3 8.5l3 3 7-7"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function OpenIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      {...frame({ height: 13, viewBox: "0 0 16 16", width: 13, ...props })}
    >
      <path
        d="M6 3h7v7M13 3L4 12"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}
