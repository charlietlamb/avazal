import type { ReactNode } from "react";
import { AccessCard } from "@/components/auth/request-access/access-card";
import { SharedCardShell } from "@/components/shared/shared-card-shell";

export function SharedCardFrame({
  actions,
  backdrop,
  body,
  footer,
  mark,
  note,
  title,
}: {
  readonly actions?: ReactNode;
  readonly backdrop?: ReactNode;
  readonly body: string;
  readonly footer?: ReactNode;
  readonly mark: ReactNode;
  readonly note?: string;
  readonly title: string;
}) {
  return (
    <SharedCardShell backdrop={backdrop} footer={footer}>
      <AccessCard>
        {mark}
        <h1 className="pt-5 font-semibold text-ink text-subject tracking-[-0.01em]">
          {title}
        </h1>
        <p className="pt-1.5 text-ink-muted text-message">{body}</p>
        {actions === undefined ? null : (
          <div className="flex gap-2 pt-7">{actions}</div>
        )}
        {note === undefined ? null : (
          <p className="pt-5 text-ink-faint text-xs leading-4">{note}</p>
        )}
      </AccessCard>
    </SharedCardShell>
  );
}
