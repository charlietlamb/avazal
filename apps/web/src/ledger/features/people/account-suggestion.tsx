import type { IdentitySuggestion } from "@/ledger/api/contract/person";
import { Button } from "@/ledger/components/controls/button";
import { AccountRow } from "@/ledger/features/people/account-row";
import { AccountValue } from "@/ledger/features/people/account-value";
import { useDismissSuggestion } from "@/ledger/features/people/use-dismiss-suggestion";
import { useLinkAccount } from "@/ledger/features/people/use-link-account";

export function AccountSuggestion({
  suggestion,
}: {
  readonly suggestion: IdentitySuggestion;
}) {
  const link = useLinkAccount();
  const dismiss = useDismissSuggestion();
  return (
    <>
      <AccountRow label="Same person?">
        <AccountValue account={suggestion.account} />
      </AccountRow>
      <div className="mt-1.5 flex items-center gap-1.5 pl-24">
        <Button
          className="rounded-md"
          disabled={link.isPending}
          onClick={() =>
            link.mutate({
              accountKey: suggestion.account.key,
              personId: suggestion.person.id,
            })
          }
          variant="outline"
        >
          Link
        </Button>
        <Button
          disabled={dismiss.isPending}
          onClick={() => dismiss.mutate(suggestion.id)}
          variant="ghost"
        >
          Dismiss
        </Button>
      </div>
    </>
  );
}
