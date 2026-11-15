import type { ReactNode } from "react";

export function OnboardingHeader({
  body,
  mark,
  title,
}: {
  readonly body: string;
  readonly mark: ReactNode;
  readonly title: string;
}) {
  return (
    <>
      {mark}
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading font-medium text-ink text-page">{title}</h1>
        <p className="text-ink-muted text-label">{body}</p>
      </div>
    </>
  );
}
