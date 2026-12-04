import type { ReactNode } from "react";

export function ComposerFrameField({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <div className="flex items-center gap-1 pt-2.5 pr-2.5 pl-3">
      <span className="pr-0.5 text-ink-faint text-label leading-4.5">
        {label}
      </span>
      {children}
    </div>
  );
}
