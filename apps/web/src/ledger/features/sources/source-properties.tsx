import type { Source } from "@/ledger/api/contract/source";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { STATUS_LABEL } from "@/ledger/components/status/status-label";
import { dayAndTime } from "@/ledger/lib/format-time";

const VISIBILITY_LABEL: Readonly<Record<Source["visibility"], string>> = {
  workspace: "Workspace",
};

const VALUE = "text-ink text-label/4.5";

export function SourceProperties({ source }: { readonly source: Source }) {
  return (
    <aside className="flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)] max-sm:w-full max-sm:px-5 max-sm:py-4 max-sm:shadow-[inset_0_0.5px_0_var(--color-border-subtle)]">
      <DetailRow className="h-8" label="Status" labelClassName="w-24">
        <div className="flex items-center gap-1.75">
          <StatusDot status={source.status} />
          <div className={VALUE}>{STATUS_LABEL[source.status]}</div>
        </div>
      </DetailRow>
      <DetailRow className="h-8" label="Visibility" labelClassName="w-24">
        <div className={VALUE}>{VISIBILITY_LABEL[source.visibility]}</div>
      </DetailRow>
      <DetailRow className="h-8" label="Owner" labelClassName="w-24">
        <div className="flex items-center gap-1.75">
          <PersonAvatar person={source.owner} size={18} />
          <div className={VALUE}>{source.owner.name.split(" ")[0]}</div>
        </div>
      </DetailRow>
      <DetailRow className="h-8" label="Created" labelClassName="w-24">
        <div className={VALUE}>{dayAndTime(source.createdAt)}</div>
      </DetailRow>
    </aside>
  );
}
