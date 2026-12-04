import type { ReactNode } from "react";

export function DialogField({
  label,
  children,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-3">
      <span className="w-22 shrink-0 font-medium text-ink text-label/4.5">
        {label}
      </span>
      {children}
    </div>
  );
}
