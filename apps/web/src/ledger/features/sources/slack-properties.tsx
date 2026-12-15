import { plural } from "@avazal/ui/lib/text/plural";
import type { Source } from "@/ledger/api/contract/source";
import {
  PropertyRow,
  PropertyValue,
} from "@/ledger/components/detail-row/property-row";

type SlackDetail = Extract<Source, { kind: "slack" }>["slack"];

export function SlackProperties({ slack }: { readonly slack: SlackDetail }) {
  return (
    <>
      <PropertyRow label="Your Slack">
        <PropertyValue>
          {slack.connected ? "Connected" : "Not connected"}
        </PropertyValue>
      </PropertyRow>
      <PropertyRow label="Organization">
        <PropertyValue>
          {slack.organization ? "Connected" : "Not connected"}
        </PropertyValue>
      </PropertyRow>
      <PropertyRow label="Connected">
        <PropertyValue>
          {plural(slack.people, "person", "people")}
        </PropertyValue>
      </PropertyRow>
      <PropertyRow label="Private">
        <PropertyValue>Channel members only</PropertyValue>
      </PropertyRow>
    </>
  );
}
