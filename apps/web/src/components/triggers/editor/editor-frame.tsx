import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { TriggersCrumbs } from "@/components/triggers/triggers-crumbs";
import { TriggersFrame } from "@/components/triggers/triggers-frame";

export function EditorFrame({
  children,
  name,
  triggerId,
}: {
  readonly children: ReactNode;
  readonly name: string;
  readonly triggerId?: TriggerId;
}) {
  return (
    <TriggersFrame
      actions={
        triggerId === undefined ? undefined : (
          <Link
            className="font-medium text-ink-body text-label leading-4.5 outline-none hover:text-ink focus-visible:text-ink"
            search={{ of: triggerId, view: "runs" }}
            to="/settings/triggers"
          >
            Runs
          </Link>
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
