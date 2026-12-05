import type { ReactNode } from "react";

export function SidebarProperty({
  label,
  icon,
  children,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex h-8 shrink-0 items-center gap-2.5 text-ink text-label/4.5">
      <span className="flex size-4 shrink-0 items-center justify-center text-icon">
        {icon}
      </span>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
