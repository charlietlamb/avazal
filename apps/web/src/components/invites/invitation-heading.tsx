import type { ReactNode } from "react";

export function InvitationHeading({
  children,
  title,
}: {
  readonly children: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="font-medium text-ink-faint text-xs leading-4">
        Invitation
      </span>
      <h1 className="font-semibold text-heading text-ink leading-7 tracking-heading">
        {title}
      </h1>
      <p className="text-ink-muted text-label leading-5">{children}</p>
    </div>
  );
}
