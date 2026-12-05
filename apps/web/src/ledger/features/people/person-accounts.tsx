import { useSuspenseQuery } from "@tanstack/react-query";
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
    <aside className="flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)]">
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
    </aside>
  );
}
