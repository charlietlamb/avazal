import type { ReactNode } from "react";

export function AuthHeading({
  title,
  children,
}: {
  readonly children?: ReactNode;
  readonly title: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="font-medium text-ink text-page/7 tracking-[-0.01em]">
        {title}
      </h1>
      {children && <p className="text-ink-muted text-label/4.5">{children}</p>}
    </div>
  );
}
