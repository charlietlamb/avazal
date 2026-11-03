import type { ReactNode } from "react";

export function MetaLine({
  icon,
  label,
  note,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly note: string | null;
}) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-label">
      <span className="flex w-3.5 shrink-0 justify-center text-icon">
        {icon}
      </span>
      <span className="truncate text-ink-body">{label}</span>
      {note === null ? null : (
        <span className="shrink-0 text-ink-faint">{note}</span>
      )}
    </p>
  );
}
