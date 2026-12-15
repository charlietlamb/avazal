import type { Source } from "@/ledger/api/contract/source";
import {
  PropertyRow,
  PropertyValue,
} from "@/ledger/components/detail-row/property-row";
import { Panel } from "@/ledger/components/panel/panel";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { StatusDot } from "@/ledger/components/status/status-dot";
import { CONNECTION_STATE } from "@/ledger/features/sources/connection-state";
import { SlackProperties } from "@/ledger/features/sources/slack-properties";
import { dayAndTime } from "@/ledger/lib/format-time";

const VISIBILITY_LABEL: Readonly<Record<Source["visibility"], string>> = {
  workspace: "Workspace",
  private: "Only you",
};

export function SourceProperties({ source }: { readonly source: Source }) {
  return (
    <Panel.Aside>
      <PropertyRow label="Status">
        <div className="flex items-center gap-1.75">
          <StatusDot status={CONNECTION_STATE[source.status].status} />
          <PropertyValue>{CONNECTION_STATE[source.status].label}</PropertyValue>
        </div>
      </PropertyRow>
      {source.kind === "slack" ? (
        <SlackProperties slack={source.slack} />
      ) : null}
      <PropertyRow label="Visibility">
        <PropertyValue>{VISIBILITY_LABEL[source.visibility]}</PropertyValue>
      </PropertyRow>
      <PropertyRow label="Owner">
        <div className="flex items-center gap-1.75">
          <PersonAvatar person={source.owner} size={18} />
          <PropertyValue>{source.owner.name.split(" ")[0]}</PropertyValue>
        </div>
      </PropertyRow>
      <PropertyRow label="Created">
        <PropertyValue>{dayAndTime(source.createdAt)}</PropertyValue>
      </PropertyRow>
    </Panel.Aside>
  );
}
