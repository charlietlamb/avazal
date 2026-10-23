import type { ReactNode } from "react";

export function ConnectState({
  action,
  art,
  description,
  title,
}: {
  readonly action: ReactNode;
  readonly art: ReactNode;
  readonly description: string;
  readonly title: string;
}) {
  return (
    <div className="flex flex-1 items-center justify-center p-8 pb-24">
      <div className="flex w-85 flex-col items-start gap-3.5">
        <div className="-ml-3.5 flex">{art}</div>
        <div className="flex flex-col gap-1.5">
          <h2 className="font-medium text-ink text-label leading-5">{title}</h2>
          <p className="text-balance text-ink-muted text-label leading-5">
            {description}
          </p>
        </div>
        <div className="flex items-center gap-2 pt-1">{action}</div>
      </div>
    </div>
  );
}
