import type { ReactNode } from "react";

interface QueryLike<Data> {
  readonly data: Data | undefined;
  readonly error: unknown;
  readonly refetch: () => unknown;
}

export function SettingsQueryState<Data>({
  children,
  noun,
  query,
  rows = 2,
}: {
  readonly children: (data: Data) => ReactNode;
  readonly noun: string;
  readonly query: QueryLike<Data>;
  readonly rows?: number;
}) {
  if (query.data !== undefined) {
    return children(query.data);
  }
  if (query.error) {
    return (
      <p className="text-[13px] text-ink-faint leading-5" role="alert">
        Couldn't load {noun}.{" "}
        <button
          className="text-ink-secondary underline-offset-2 hover:underline"
          onClick={() => query.refetch()}
          type="button"
        >
          Try again
        </button>
      </p>
    );
  }
  return (
    <div
      aria-busy="true"
      aria-label={`Loading ${noun}`}
      className="flex flex-col divide-y divide-border rounded-[10px] border border-border"
      role="status"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div className="flex h-[60px] items-center gap-4 px-4" key={index}>
          <div className="flex flex-1 flex-col gap-1.5">
            <span className="h-3 w-32 animate-pulse rounded bg-selected" />
            <span className="h-2.5 w-48 animate-pulse rounded bg-selected/70" />
          </div>
        </div>
      ))}
    </div>
  );
}
