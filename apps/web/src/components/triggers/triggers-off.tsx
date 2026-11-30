import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { LightningIcon } from "@phosphor-icons/react";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";
import { TriggersFrame } from "@/components/triggers/triggers-frame";

export function TriggersOff() {
  const workspace = useWorkspaces().active?.name ?? "your workspace";
  return (
    <TriggersFrame title="Triggers">
      <div
        className="flex min-h-0 flex-1 items-center justify-center px-6 pb-23"
        data-design="triggers-off"
      >
        <EmptyState className="w-90">
          <EmptyState.Icon>
            <span className="mb-1.5 flex size-8 shrink-0 items-center justify-center rounded-control border border-hairline bg-chip">
              <LightningIcon className="size-4 text-icon" />
            </span>
          </EmptyState.Icon>
          <EmptyState.Title className="font-medium text-message leading-5">
            Triggers aren’t on for {workspace} yet.
          </EmptyState.Title>
          <EmptyState.Description className="text-ink-muted leading-4.5">
            We’ll let you know when they are.
          </EmptyState.Description>
        </EmptyState>
      </div>
    </TriggersFrame>
  );
}
