import type { ReactNode } from "react";

export function SlackDemoMessage({
  avatar,
  name,
  time,
  label,
  children,
}: {
  readonly avatar: ReactNode;
  readonly name: string;
  readonly time: string;
  readonly label?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      {avatar}
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex flex-wrap items-center gap-x-2">
          <span className="font-semibold text-ink text-label">{name}</span>
          {label ? (
            <span className="rounded-xs bg-alpha-6 px-1 font-medium text-ink-muted text-xs">
              {label}
            </span>
          ) : null}
          <span className="text-ink-muted text-xs tabular-nums">{time}</span>
        </div>
        <div className="text-ink-body text-message">{children}</div>
      </div>
    </div>
  );
}
