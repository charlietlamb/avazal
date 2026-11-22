import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { TriggersFrame } from "@/components/triggers/triggers-frame";

export function EditorFrame({
  children,
  name,
}: {
  readonly children: ReactNode;
  readonly name: string;
}) {
  return (
    <TriggersFrame
      title={
        <>
          <Link
            className="font-medium text-ink-faint hover:text-ink"
            to="/settings/triggers"
          >
            Triggers
          </Link>
          <span className="font-normal text-ink-subtle">/</span>
          <span className="truncate">{name}</span>
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-col items-center gap-5 overflow-y-auto px-10 py-7">
        {children}
      </div>
    </TriggersFrame>
  );
}
