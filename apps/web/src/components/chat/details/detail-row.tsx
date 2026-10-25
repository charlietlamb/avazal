import type { ReactNode } from "react";

export function DetailRow({
  action,
  children,
  title,
}: {
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly title: string;
}) {
  return (
    <div className="flex items-center gap-4 border-border border-b py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium text-ink text-label leading-4">
          {title}
        </span>
        {children}
      </div>
      {action}
    </div>
  );
}

export function DetailValue({ children }: { readonly children: ReactNode }) {
  return (
    <span className="max-w-110 text-ink-muted text-label leading-5">
      {children}
    </span>
  );
}
