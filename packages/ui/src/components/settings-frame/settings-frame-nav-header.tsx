import type { ReactNode } from "react";

export function SettingsFrameNavHeader({
  children,
  title,
}: {
  readonly children?: ReactNode;
  readonly title: string;
}) {
  return (
    <div className="titlebar flex h-9 shrink-0 items-center justify-between gap-2 px-2">
      <span className="px-2 font-semibold text-ink text-label leading-4">
        {title}
      </span>
      {children}
    </div>
  );
}
