import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { cn } from "@avazal/ui/lib/utils";
import { LightningIcon } from "@phosphor-icons/react";
import { TriggersCrumbs } from "@/components/triggers/triggers-crumbs";
import type { TriggersHeaderProps } from "@/components/triggers/triggers-header";

export function TriggersHeaderBar({
  actions,
  name,
  ruled,
  status,
}: TriggersHeaderProps) {
  return (
    <HeaderBar
      className={cn(
        "gap-2 border-border-subtle",
        !ruled && "border-transparent"
      )}
      size="lg"
    >
      <LightningIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-icon"
        weight="bold"
      />
      <HeaderBar.Title className="flex min-w-0 items-center gap-2">
        {name === undefined ? "Triggers" : <TriggersCrumbs name={name} />}
        {status}
      </HeaderBar.Title>
      {actions === undefined ? null : (
        <HeaderBar.Actions className="ml-auto">{actions}</HeaderBar.Actions>
      )}
    </HeaderBar>
  );
}
