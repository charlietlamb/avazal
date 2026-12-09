import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import { Segmented } from "@/ledger/components/controls/segmented";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ScopeChooser } from "@/ledger/features/sources/scope-chooser";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import { SlackConnectPrompt } from "@/ledger/features/sources/slack-connect-prompt";
import { SlackAlert } from "@/ledger/features/sources/slack-notice";
import {
  TARGET_COPY,
  targetItems,
} from "@/ledger/features/sources/target-item";
import {
  confirmLabelOf,
  type Editing,
  SAVES_TO,
  type TargetTab,
} from "@/ledger/features/sources/target-tabs";
import { useManager } from "@/ledger/features/sources/use-manager";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { useTargetTabs } from "@/ledger/features/sources/use-target-tabs";
import { targetsOptions } from "@/ledger/queries/target-queries";

export const ORGANIZATION_CHANNELS = {
  edit: "Edit organization channels",
} as const;

interface ChooserProps {
  readonly active?: boolean;
  readonly confirmLabel: string;
  readonly onSaved: () => void;
  readonly source: ConnectionSource;
}

function TargetsChooser({
  active,
  confirmLabel,
  onSaved,
  source,
  via,
}: ChooserProps & { readonly via?: Editing }) {
  const manager = useManager();
  const organization = via === "organization";
  const { data } = useSuspenseQuery(targetsOptions(source.id, organization));
  const { noun, unit } = TARGET_COPY[source.kind];
  const save = useScopeSave({
    sourceId: source.id,
    unit,
    onSaved,
    organization,
  });
  return (
    <ScopeChooser
      active={active}
      confirmLabel={confirmLabelOf(via, confirmLabel)}
      disabled={!manager && (source.kind !== "slack" || organization)}
      items={targetItems(source.kind, data, via)}
      noun={noun}
      onLater={onSaved}
      onSave={(ids) => save.mutate(ids)}
      pending={save.isPending}
      {...(via === undefined ? {} : { note: SAVES_TO[via] })}
    />
  );
}

function TabPane({
  tab,
  ...props
}: ChooserProps & { readonly tab: TargetTab }) {
  if (!tab.connected) {
    return <SlackConnectPrompt source={props.source} via={tab.value} />;
  }
  return (
    <>
      <SlackAlert via={tab.value} />
      <TargetsChooser via={tab.value} {...props} />
    </>
  );
}

function TargetsBody({
  opened,
  ...props
}: ChooserProps & { readonly opened: Editing }) {
  const { options, select, tab, tabs } = useTargetTabs(props.source, opened);
  if (tabs.length === 0) {
    return <TargetsChooser {...props} />;
  }
  if (tabs.length === 1) {
    return <TabPane tab={tabs[0] as TargetTab} {...props} />;
  }
  return (
    <>
      <Segmented
        aria-label="Connection"
        className="*:flex-1"
        onValueChange={select}
        options={options}
        value={tab}
      />
      {tabs.map((each) => (
        <div
          className={cn(each.value === tab ? "contents" : "hidden")}
          key={each.value}
        >
          <TabPane active={each.value === tab} tab={each} {...props} />
        </div>
      ))}
    </>
  );
}

export function TargetsDialog({
  confirmLabel,
  onOpenChange,
  open,
  organization = false,
  source,
}: {
  readonly confirmLabel: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly open: boolean;
  readonly organization?: boolean;
  readonly source: ConnectionSource;
}) {
  return (
    <ScopeDialog
      meta={
        <>
          <SourceIcon className="text-icon" kind={source.kind} size={14} />
          <div className="min-w-0 truncate font-medium text-ink-muted text-label/4.5">
            {source.name}
          </div>
        </>
      }
      onOpenChange={onOpenChange}
      open={open}
      title={TARGET_COPY[source.kind].title}
    >
      <TargetsBody
        confirmLabel={confirmLabel}
        onSaved={() => onOpenChange(false)}
        opened={organization ? "organization" : "personal"}
        source={source}
      />
    </ScopeDialog>
  );
}
