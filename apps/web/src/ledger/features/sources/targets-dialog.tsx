import { useSuspenseQuery } from "@tanstack/react-query";
import type { ConnectionSource } from "@/ledger/api/contract/source";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ScopeChooser } from "@/ledger/features/sources/scope-chooser";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import {
  TARGET_COPY,
  targetItems,
} from "@/ledger/features/sources/target-item";
import { useManager } from "@/ledger/features/sources/use-manager";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import { targetsOptions } from "@/ledger/queries/target-queries";

export type Editing = "personal" | "organization";

export const ORGANIZATION_CHANNELS = {
  title: "Choose channels for the organization",
  edit: "Edit organization channels",
  joins: "Slack shows “Avazal joined” in each channel you pick",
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
  return (
    <ScopeDialog
      meta={
        <>
          <SourceIcon className="text-icon" kind={source.kind} size={14} />
          <div className="min-w-0 truncate font-medium text-ink-muted text-label/4.5">
            {organization
              ? `${source.name} · ${ORGANIZATION_CHANNELS.joins}`
              : source.name}
          </div>
        </>
      }
      onOpenChange={onOpenChange}
      open={open}
      title={
        organization
          ? ORGANIZATION_CHANNELS.title
          : TARGET_COPY[source.kind].title
      }
    >
      <TargetsChooser
        confirmLabel={confirmLabel}
        onSaved={() => onOpenChange(false)}
        organization={organization}
        source={source}
      />
    </ScopeDialog>
  );
}
