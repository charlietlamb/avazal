import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, use } from "react";
import { TRIGGER_PLANE } from "@/components/triggers/trigger-plane-style";
import { TriggersHeader } from "@/components/triggers/triggers-header";
import { TriggersHeaderBar } from "@/components/triggers/triggers-header-bar";

export function TriggersFrame({
  actions,
  children,
  name,
  raised = false,
  status,
  tabs,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly name?: string;
  readonly raised?: boolean;
  readonly status?: ReactNode;
  readonly tabs?: ReactNode;
}) {
  const Header = use(TriggersHeader) ?? TriggersHeaderBar;
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        raised && TRIGGER_PLANE
      )}
    >
      <Header
        actions={actions}
        name={name}
        ruled={tabs === undefined}
        status={status}
      />
      {tabs === undefined ? null : (
        <div className="-mt-px shrink-0 border-border-subtle border-b px-5">
          {tabs}
        </div>
      )}
      {children}
    </div>
  );
}
