import type { ReactNode } from "react";

export function ComposerFramePrompt({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="flex px-4 pt-2 pb-1.5">{children}</div>;
}
