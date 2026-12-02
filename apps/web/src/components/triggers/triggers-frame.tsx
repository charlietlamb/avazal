import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon, LightningIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { TRIGGER_PLANE } from "@/components/triggers/trigger-plane-style";

export function TriggersFrame({
  actions,
  children,
  onBack,
  raised = false,
  tabs,
  title,
}: {
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly onBack?: (() => void) | undefined;
  readonly raised?: boolean;
  readonly tabs?: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        raised && TRIGGER_PLANE
      )}
    >
      <HeaderBar
        className={cn(
          "gap-2 border-border-subtle",
          tabs !== undefined && "border-transparent"
        )}
        size="lg"
      >
        {onBack === undefined ? (
          <LightningIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-icon"
            weight="bold"
          />
        ) : (
          <IconButton aria-label="Back to Triggers" onClick={onBack}>
            <CaretLeftIcon />
          </IconButton>
        )}
        <HeaderBar.Title className="flex min-w-0 items-center gap-2">
          {title}
        </HeaderBar.Title>
        {actions === undefined ? null : (
          <HeaderBar.Actions className="ml-auto">{actions}</HeaderBar.Actions>
        )}
      </HeaderBar>
      {tabs === undefined ? null : (
        <div className="-mt-px shrink-0 border-border-subtle border-b px-5">
          {tabs}
        </div>
      )}
      {children}
    </div>
  );
}
