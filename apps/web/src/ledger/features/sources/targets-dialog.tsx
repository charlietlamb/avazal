import { cn } from "@avazal/ui/lib/utils";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Segmented,
  type SegmentedOption,
} from "@/ledger/components/controls/segmented";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ScopeChooser } from "@/ledger/features/sources/scope-chooser";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import { SlackConnectionNotice } from "@/ledger/features/sources/slack-connection-notice";
import {
  TARGET_COPY,
  targetItems,
} from "@/ledger/features/sources/target-item";
import { useManager } from "@/ledger/features/sources/use-manager";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { useTargetTabs } from "@/ledger/features/sources/use-target-tabs";
import { targetsOptions } from "@/ledger/queries/target-queries";

export type Editing = "personal" | "organization";

const TABS: readonly SegmentedOption<Editing>[] = [
  { value: "personal", label: "Personal" },
  { value: "organization", label: "Organization" },
];

const SAVE = {
  personal: "Save personal",
  organization: "Save organization",
} as const satisfies Record<Editing, string>;

export const ORGANIZATION_CHANNELS = {
  title: "Choose channels for the organization",
  edit: "Edit organization channels",
} as const;

function TargetsChooser({
  confirmLabel,
  onSaved,
  organization,
  source,
}: {
  readonly confirmLabel: string;
  readonly onSaved: () => void;
  readonly organization: boolean;
  readonly source: ConnectionSource;
}) {
  const manager = useManager();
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
      confirmLabel={confirmLabel}
      disabled={!manager}
      items={targetItems(source.kind, data)}
      noun={noun}
      onLater={onSaved}
      onSave={(ids) => save.mutate(ids)}
      pending={save.isPending}
    />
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
  const { reset, select, tab, tabs } = useTargetTabs(
    source,
    organization ? "organization" : "personal"
  );
  const tabbed = tabs.length > 1;
  const close = (next: boolean) => {
    if (!next) {
      reset();
    }
    onOpenChange(next);
  };
  const layout = localStorage.getItem("mock-tabs") ?? "below";
  const switcher = tabbed ? (
    <Segmented
      aria-label="Connection"
      className={layout === "below" ? "[&>*]:flex-1" : undefined}
      onValueChange={select}
      options={TABS}
      value={tab}
    />
  ) : null;
  const panes = tabs.map((each) => (
    <div className={cn(each === tab ? "contents" : "hidden")} key={each}>
      {source.kind === "slack" ? (
        <SlackConnectionNotice organization={each === "organization"} />
      ) : null}
      <TargetsChooser
        confirmLabel={tabbed ? SAVE[each] : confirmLabel}
        onSaved={() => close(false)}
        organization={each === "organization"}
        source={source}
      />
    </div>
  ));
  const title =
    tab === "organization" && !tabbed
      ? ORGANIZATION_CHANNELS.title
      : TARGET_COPY[source.kind].title;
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
      onOpenChange={close}
      open={open}
      title={
        layout === "header" && switcher ? (
          <span className="flex items-center justify-between gap-3">
            {title}
            {switcher}
          </span>
        ) : (
          title
        )
      }
    >
      {layout === "below" ? switcher : null}
      {layout === "sidebar" && tabbed ? (
        <div className="flex min-h-0 gap-4">
          <div className="flex w-32 shrink-0 flex-col gap-0.5">
            {TABS.map((option) => (
              <button
                className={cn(
                  "h-7 rounded-md px-2 text-left text-label text-ink-muted",
                  option.value === tab && "bg-selected text-ink"
                )}
                key={option.value}
                onClick={() => select(option.value)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4">{panes}</div>
        </div>
      ) : (
        panes
      )}
    </ScopeDialog>
  );
}
