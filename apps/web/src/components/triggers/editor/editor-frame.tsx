import type { ReactNode } from "react";
import { HistoryLink } from "@/components/triggers/history-link";
import { TriggersCrumbs } from "@/components/triggers/triggers-crumbs";
import { TriggersFrame } from "@/components/triggers/triggers-frame";

export function EditorFrame({
  children,
  name,
  triggerId,
}: {
  readonly children: ReactNode;
  readonly name: string;
  readonly triggerId?: string;
}) {
  return (
    <TriggersFrame
      actions={
        triggerId === undefined ? undefined : (
          <HistoryLink trigger={triggerId} />
        )
      }
      title={<TriggersCrumbs name={name} />}
    >
      <div className="flex min-h-0 flex-1 flex-col items-center gap-5 overflow-y-auto px-10 py-7">
        {children}
      </div>
    </TriggersFrame>
  );
}
