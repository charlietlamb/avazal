import { plural } from "@avazal/ui/lib/text/plural";
import { useSuspenseQuery } from "@tanstack/react-query";
import type { LinearTeam } from "@/ledger/api/contract/linear";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { ScopeChooser } from "@/ledger/features/sources/scope-chooser";
import { ScopeDialog } from "@/ledger/features/sources/scope-dialog";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { useScopeSave } from "@/ledger/features/sources/use-scope-save";
import {
  linearStatusOptions,
  linearTeamsOptions,
  saveLinearTeamsMutation,
} from "@/ledger/queries/linear-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

const itemOf = (team: LinearTeam): ScopeItem => ({
  id: team.id,
  name: team.name,
  selected: team.selected,
  meta: `${team.key} · ${plural(team.issueCount, "issue")}`,
});

function LinearMeta({ organizationId }: { readonly organizationId: string }) {
  const { data } = useSuspenseQuery(linearStatusOptions());
  const connection = data.connections.find(
    (candidate) => candidate.organizationId === organizationId
  );
  return (
    <>
      <SourceIcon className="text-icon" kind="linear" size={14} />
      <div className="min-w-0 truncate font-medium text-ink-muted text-label/4.5">
        {connection?.name ?? "Linear"}
      </div>
    </>
  );
}

function LinearChooser({
  organizationId,
  confirmLabel,
  onSaved,
}: {
  readonly organizationId: string;
  readonly confirmLabel: string;
  readonly onSaved: () => void;
}) {
  const { data: session } = useSuspenseQuery(sessionOptions());
  const { data } = useSuspenseQuery(linearTeamsOptions(organizationId));
  const save = useScopeSave({
    mutation: saveLinearTeamsMutation(organizationId),
    refresh: [
      linearTeamsOptions(organizationId).queryKey,
      linearStatusOptions().queryKey,
    ],
    unit: ["team", "teams"],
    onSaved,
  });
  return (
    <ScopeChooser
      confirmLabel={confirmLabel}
      disabled={session.role === "member"}
      items={data.items.map(itemOf)}
      noun="teams"
      onLater={onSaved}
      onSave={(ids) => save.mutate(ids)}
      pending={save.isPending}
    />
  );
}

export function LinearScopeDialog({
  organizationId,
  open,
  onOpenChange,
  confirmLabel,
}: {
  readonly organizationId: string;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly confirmLabel: string;
}) {
  return (
    <ScopeDialog
      meta={<LinearMeta organizationId={organizationId} />}
      onOpenChange={onOpenChange}
      open={open}
      title="Choose teams"
    >
      <LinearChooser
        confirmLabel={confirmLabel}
        onSaved={() => onOpenChange(false)}
        organizationId={organizationId}
      />
    </ScopeDialog>
  );
}
