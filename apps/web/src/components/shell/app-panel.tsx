import type { ReactNode } from "react";

export function AppPanel({
  bar,
  children,
  overlay,
}: {
  readonly bar: ReactNode;
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col desktop:pt-10 pt-2 pr-2 pb-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2">
      {bar}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-clip rounded-panel border-border border-thin bg-panel shadow-panel">
        <div className="flex min-h-0 flex-1">{children}</div>
        {overlay}
      </main>
    </div>
  );
}
