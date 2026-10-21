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
    <div className="flex min-w-0 flex-1 flex-col py-2 pr-2 max-md:pl-2 md:peer-data-[state=collapsed]:pl-2">
      <main className="relative flex min-h-0 flex-1 flex-col overflow-clip rounded-panel border-[0.5px] border-border bg-panel shadow-panel">
        {bar}
        <div className="flex min-h-0 flex-1">{children}</div>
        {overlay}
      </main>
    </div>
  );
}
