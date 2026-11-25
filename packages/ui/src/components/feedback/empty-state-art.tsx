import type { ReactNode } from "react";

const TONES = {
  empty: { dash: undefined, rows: true },
  missing: { dash: "3 3", rows: false },
} as const;

export function EmptyStateArt({
  children,
  tone = "empty",
}: {
  readonly children: ReactNode;
  readonly tone?: keyof typeof TONES;
}) {
  const look = TONES[tone];
  return (
    <div className="relative mb-3.5 h-24 w-33 shrink-0">
      <svg
        aria-hidden="true"
        fill="none"
        height="96"
        viewBox="0 0 132 96"
        width="132"
      >
        <rect
          className="fill-art-right stroke-art-soft"
          height="20"
          rx="5"
          width="72"
          x="30"
          y="14"
        />
        <rect
          className="fill-art-left stroke-art-soft"
          height="24"
          rx="6"
          width="88"
          x="22"
          y="26"
        />
        <rect
          className="fill-art-face stroke-art-line"
          height="40"
          rx="8"
          strokeDasharray={look.dash}
          strokeWidth={1.25}
          width="104"
          x="14"
          y="40"
        />
        {look.rows ? (
          <>
            <circle
              className="fill-art-cell stroke-art-soft"
              cx="34"
              cy="60"
              r="8"
            />
            <rect
              className="fill-art-soft"
              height="4"
              rx="2"
              width="40"
              x="48"
              y="54"
            />
            <rect
              className="fill-art-cell"
              height="4"
              rx="2"
              width="28"
              x="48"
              y="63"
            />
          </>
        ) : null}
      </svg>
      <span
        aria-hidden="true"
        className="absolute top-7.75 left-23.25 flex size-5.5 items-center justify-center rounded-full bg-art-accent text-panel ring-3 ring-panel [&>svg]:size-3"
      >
        {children}
      </span>
    </div>
  );
}
