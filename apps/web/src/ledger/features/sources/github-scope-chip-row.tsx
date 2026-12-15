import type { ReactNode } from "react";

export function GitHubScopeChipRow({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap gap-1.5 pt-0.5 pr-2 pb-2.5 pl-8">
      {children}
    </div>
  );
}
