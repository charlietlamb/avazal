import type { ReactNode } from "react";

export function MediaFailureNote({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <span className="line-clamp-2 max-w-full break-words text-ink-faint text-xs">
      {children}
    </span>
  );
}
