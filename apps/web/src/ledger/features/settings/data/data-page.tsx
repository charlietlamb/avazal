import { useSuspenseQuery } from "@tanstack/react-query";
import { Panel } from "@/ledger/components/panel/panel";
import { ForgetRow } from "@/ledger/features/settings/data/forget-row";
import { UsageRow } from "@/ledger/features/settings/data/usage-row";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { peopleOptions } from "@/ledger/queries/people-queries";
import { usageOptions } from "@/ledger/queries/settings-queries";

export function DataPage() {
  const { data: usage } = useSuspenseQuery(usageOptions());
  const { data: people } = useSuspenseQuery(peopleOptions());
  const peak = Math.max(...usage.bySource.map((source) => source.count));
  const personOptions = people.items.map((person) => ({
    label: person.name,
    value: person.id as string,
  }));
  const sourceOptions = usage.bySource.map((source) => ({
    label: source.name,
    value: source.kind as string,
  }));

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Data</Panel.Title>
      </Panel.Header>
      <Settings>
        <Settings.Section
          aside={
            <span className="font-features-['tnum']">
              {usage.total.toLocaleString("en-US")}
            </span>
          }
          title="Events, last 30 days"
        >
          {usage.bySource.map((source) => (
            <UsageRow key={source.kind} peak={peak} source={source} />
          ))}
        </Settings.Section>
        <Settings.Section title="Forget data">
          <ForgetRow
            label="Person"
            options={personOptions}
            placeholder="Choose a person"
          />
          <ForgetRow
            label="Source"
            options={sourceOptions}
            placeholder="Choose a source"
          />
        </Settings.Section>
      </Settings>
    </Panel>
  );
}
