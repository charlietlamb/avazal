import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import type { ReactNode } from "react";
import { AgentMark } from "@/components/agents/agent-mark";

export function ConnectHeader({
  children,
  harness,
  title,
}: {
  readonly children?: ReactNode;
  readonly harness: HarnessId | null;
  readonly title: string;
}) {
  return (
    <DialogFrame.Header>
      {harness === null ? null : (
        <span className="flex h-6 shrink-0 items-center">
          <AgentMark harness={harness} />
        </span>
      )}
      <DialogFrame.Heading>
        <DialogFrame.Title>{title}</DialogFrame.Title>
        {children === undefined ? null : (
          <DialogFrame.Description>{children}</DialogFrame.Description>
        )}
      </DialogFrame.Heading>
      <DialogFrame.Close />
    </DialogFrame.Header>
  );
}
