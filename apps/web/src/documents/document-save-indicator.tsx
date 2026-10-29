export function DocumentSaveIndicator({ status }: { readonly status: string }) {
  return (
    <span
      aria-live="polite"
      className="shrink-0 truncate pr-2 text-ink-faint text-xs"
      role="status"
    >
      {status}
    </span>
  );
}
