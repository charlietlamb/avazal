import type { ReactNode } from "react";

export function SurfaceState({
  action,
  description,
  icon,
  title,
}: {
  readonly action?: ReactNode;
  readonly description: ReactNode;
  readonly icon: ReactNode;
  readonly title: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-6 pb-6 text-center [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-ink-faint">
      {icon}
      <h2 className="text-balance pt-1 font-medium text-ink-body text-label">
        {title}
      </h2>
      <p className="max-w-100 text-pretty text-ink-faint text-xs">
        {description}
      </p>
      {action === undefined ? null : <div className="pt-2.5">{action}</div>}
    </div>
  );
}
