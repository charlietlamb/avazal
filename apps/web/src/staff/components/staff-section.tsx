import type { ReactNode } from "react";

export function StaffSection({
  title,
  action,
  children,
}: {
  readonly title: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex h-7 items-center justify-between gap-3">
        <h2 className="font-semibold text-ink text-sm/5">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
