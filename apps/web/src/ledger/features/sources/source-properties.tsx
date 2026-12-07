import type { Source } from "@/ledger/api/contract/source";
import { DetailRow } from "@/ledger/components/detail-row/detail-row";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { CONNECTION_STATE } from "@/ledger/features/sources/connection-state";
import { dayAndTime } from "@/ledger/lib/format-time";

const VISIBILITY_LABEL: Readonly<Record<Source["visibility"], string>> = {
  workspace: "Workspace",
  private: "Only you",
};

const VALUE = "text-ink text-label/4.5";

export function SourceProperties({ source }: { readonly source: Source }) {
  return (
    <Panel.Aside>
      <DetailRow className="h-8" label="Status" labelClassName="w-24">
        <div className="flex items-center gap-1.75">
          <StatusDot status={CONNECTION_STATE[source.status].status} />
          <div className={VALUE}>{CONNECTION_STATE[source.status].label}</div>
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
    </Panel.Aside>
  );
}
