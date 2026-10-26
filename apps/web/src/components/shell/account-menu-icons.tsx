import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.3,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const glyph = (paths: readonly string[]) => (props: IconProps) => (
  <svg aria-hidden="true" height={15} viewBox="0 0 16 16" width={15} {...props}>
    {paths.map((d) => (
      <path d={d} key={d} {...STROKE} />
    ))}
  </svg>
);

export const AccountBellIcon = glyph([
  "M4.5 10.5V7a3.5 3.5 0 0 1 7 0v3.5l1 1.5h-9ZM6.8 13.5h2.4",
]);

export const AccountBellOffIcon = glyph([
  "M4 11V7.5a4 4 0 0 1 6.5-3.1M12 7.5V11l1 1.5H5M2.5 2.5l11 11M6.5 13.5a1.5 1.5 0 0 0 3 0",
]);

export const AccountSignOutIcon = glyph([
  "M9.5 3.5h3v9h-3M7 5.5 4.5 8 7 10.5M4.5 8H11",
]);

export function AccountPersonIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={15}
      viewBox="0 0 16 16"
      width={15}
      {...props}
    >
      <circle cx="8" cy="5.5" r="2.5" {...STROKE} />
      <path d="M3 13.5c.5-2.5 2.5-4 5-4s4.5 1.5 5 4" {...STROKE} />
    </svg>
  );
}

export function AccountSlidersIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={15}
      viewBox="0 0 16 16"
      width={15}
      {...props}
    >
      <path d="M3 5h10M3 11h10" {...STROKE} />
      <circle className="fill-menu" cx="6" cy="5" r="1.6" {...STROKE} />
      <circle className="fill-menu" cx="10" cy="11" r="1.6" {...STROKE} />
    </svg>
  );
}

export function AccountSmileIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={15}
      viewBox="0 0 16 16"
      width={15}
      {...props}
    >
      <circle cx="8" cy="8" r="5.75" {...STROKE} />
      <path d="M6 9.5c.5.6 1.2 1 2 1s1.5-.4 2-1" {...STROKE} />
      <circle cx="6.25" cy="6.75" fill="currentColor" r=".7" />
      <circle cx="9.75" cy="6.75" fill="currentColor" r=".7" />
    </svg>
  );
}

export function AccountChevronIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={12}
      viewBox="0 0 16 16"
      width={12}
      {...props}
    >
      <path d="m6 4 4 4-4 4" {...STROKE} strokeWidth={1.4} />
    </svg>
  );
}

export function AccountCloseIcon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      height={10}
      viewBox="0 0 24 24"
      width={10}
      {...props}
    >
      <path d="M18 6 6 18M6 6l12 12" {...STROKE} strokeWidth={2.5} />
    </svg>
  );
}
