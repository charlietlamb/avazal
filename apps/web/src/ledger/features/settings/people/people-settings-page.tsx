import { useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SearchBox } from "@/ledger/components/controls/search-box";
import { Panel } from "@/ledger/components/panel/panel";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { LinkedRow } from "@/ledger/features/settings/people/linked-row";
import { SuggestionRow } from "@/ledger/features/settings/people/suggestion-row";
import { UnlinkedRow } from "@/ledger/features/settings/people/unlinked-row";
import {
  identitiesOptions,
  peopleOptions,
} from "@/ledger/queries/people-queries";

const matches = (needle: string, ...texts: readonly string[]) =>
  texts.some((text) => text.toLowerCase().includes(needle));

export function PeopleSettingsPage() {
  const { data: identities } = useSuspenseQuery(identitiesOptions());
  const { data: people } = useSuspenseQuery(peopleOptions());
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const options = people.items.map((person) => ({
    label: person.name,
    value: person.id as string,
  }));
  const suggestions = identities.suggestions.filter((suggestion) =>
    matches(needle, suggestion.person.name, suggestion.account.handle)
  );
  const linked = identities.linked.filter((entry) =>
    matches(
      needle,
      entry.person.name,
      ...entry.accounts.map((account) => account.handle)
    )
  );
  const unlinked = identities.unlinked.filter((account) =>
    matches(needle, account.handle)
  );

  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>People</Panel.Title>
      </Panel.Header>
      <Settings>
        <Settings.Toolbar>
          <SearchBox
            className="w-65"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people and accounts"
            value={query}
          />
        </Settings.Toolbar>
        {suggestions.length > 0 && (
          <Settings.Section title="Suggested">
            {suggestions.map((suggestion) => (
              <SuggestionRow key={suggestion.id} suggestion={suggestion} />
            ))}
          </Settings.Section>
        )}
        {linked.length > 0 && (
          <Settings.Section title="Linked">
            {linked.map((entry) => (
              <LinkedRow key={entry.person.id} linked={entry} />
            ))}
          </Settings.Section>
        )}
        {unlinked.length > 0 && (
          <Settings.Section title="Not linked">
            {unlinked.map((account) => (
              <UnlinkedRow
                account={account}
                key={account.key}
                options={options}
              />
            ))}
          </Settings.Section>
        )}
      </Settings>
    </Panel>
  );
}
