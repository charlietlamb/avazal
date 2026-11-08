export function DocumentSaveIndicator({
  status,
  synced = false,
}: {
  readonly status: string;
  readonly synced?: boolean;
}) {
  return (
    <span
      aria-live="polite"
      className="flex min-w-0 shrink-0 items-center gap-1.5 pr-2 text-ink-faint text-xs"
      role="status"
      title={synced ? status : undefined}
    >
      {synced ? (
        <span
          aria-hidden="true"
          className="size-1.5 shrink-0 rounded-full bg-presence"
        />
      ) : null}
      <span className="truncate" data-status-label={synced ? "" : undefined}>
        {status}
      </span>
    </span>
  );
}
