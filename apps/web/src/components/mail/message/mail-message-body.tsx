import type { ReactNode } from "react";

export function MailMessageBody({
  children,
}: {
  readonly children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 max-w-170 flex-col pt-0.5">{children}</div>
  );
}
