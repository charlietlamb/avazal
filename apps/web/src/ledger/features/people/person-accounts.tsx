import { useSuspenseQuery } from "@tanstack/react-query";
import { Panel } from "@/ledger/components/panel/panel";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ACCOUNT_LABEL } from "@/ledger/features/people/account-label";
import { AccountRow } from "@/ledger/features/people/account-row";
import { AccountSuggestion } from "@/ledger/features/people/account-suggestion";
import { AccountValue } from "@/ledger/features/people/account-value";
import {
  identitiesOptions,
  personOptions,
} from "@/ledger/queries/people-queries";

export function PersonAccounts({ personId }: { readonly personId: string }) {
  const { data: person } = useSuspenseQuery(personOptions(personId));
  const { data: identities } = useSuspenseQuery(identitiesOptions());
  const suggestions = identities.suggestions.filter(
    (suggestion) => suggestion.person.id === personId
  );
  return (
    <Panel.Aside>
      {person.accounts.map((account) => (
        <AccountRow key={account.key} label={ACCOUNT_LABEL[account.kind]}>
          <AccountValue account={account} />
        </AccountRow>
      ))}
      {person.email && (
        <AccountRow label="Email">
          <TruncatedText className="text-ink text-label/4.5">
            {person.email}
          </TruncatedText>
        </AccountRow>
      )}
      {suggestions.map((suggestion) => (
        <AccountSuggestion key={suggestion.id} suggestion={suggestion} />
      ))}
    </Panel.Aside>
  );
}
