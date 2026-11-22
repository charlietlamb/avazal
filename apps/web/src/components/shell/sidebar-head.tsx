import type { ReactNode } from "react";

export function SidebarHead({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title?: string;
}) {
  return (
    <div className="titlebar flex h-11 shrink-0 items-center gap-1 px-2">
      {title === undefined ? null : (
        <h1 className="min-w-0 flex-1 truncate pl-2 font-semibold text-ink text-label">
          {title}
        </h1>
      )}
      {children}
    </div>
  );
}
