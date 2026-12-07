import { useSuspenseQuery } from "@tanstack/react-query";
import type { Person } from "@/ledger/api/contract/person";
import { Panel } from "@/ledger/components/panel/panel";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { ACCOUNT_LABEL } from "@/ledger/features/people/account-label";
import { AccountRow } from "@/ledger/features/people/account-row";
import { AccountSuggestion } from "@/ledger/features/people/account-suggestion";
import { AccountUnlink } from "@/ledger/features/people/account-unlink";
import { AccountValue } from "@/ledger/features/people/account-value";
import { suggestionsOptions } from "@/ledger/queries/people-queries";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function PersonAccounts({ person }: { readonly person: Person }) {
  const { data: suggestions } = useSuspenseQuery(suggestionsOptions());
  const { data: viewer } = useSuspenseQuery(sessionOptions());
  const decides = viewer.role !== "member";
  return (
    <Panel.Aside>
      {person.accounts.map((account) => (
        <AccountRow key={account.key} label={ACCOUNT_LABEL[account.kind]}>
          <AccountValue account={account} />
          {decides &&
            account.tier !== "verified" &&
            person.accounts.length > 1 &&
            person.personId && (
              <AccountUnlink account={account} personId={person.personId} />
            )}
        </AccountRow>
      ))}
      {person.email && (
        <AccountRow label="Email">
          <TruncatedText className="text-ink text-label/4.5">
            {person.email}
          </TruncatedText>
        </AccountRow>
      )}
      {suggestions.items
        .filter(
          (suggestion) => decides && suggestion.personId === person.personId
        )
        .map((suggestion) => (
          <AccountSuggestion key={suggestion.actor} suggestion={suggestion} />
        ))}
    </Panel.Aside>
  );
}
