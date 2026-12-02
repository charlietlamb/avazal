import type { ReactNode } from "react";
import { TriggersCrumbs } from "@/components/triggers/triggers-crumbs";
import { TriggersFrame } from "@/components/triggers/triggers-frame";

export const EDITOR_BODY =
  "flex min-h-0 flex-1 flex-col items-center gap-5 overflow-y-auto px-10 py-7";

export function EditorFrame({
  children,
  name,
}: {
  readonly children: ReactNode;
  readonly name: string;
}) {
  return (
    <TriggersFrame title={<TriggersCrumbs name={name} />}>
      <div className={EDITOR_BODY}>{children}</div>
    </TriggersFrame>
  );
}
