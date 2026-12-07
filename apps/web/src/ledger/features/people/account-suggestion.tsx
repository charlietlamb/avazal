import { useSuspenseQuery } from "@tanstack/react-query";
import { Button } from "@/ledger/components/controls/button";
import { AccountRow } from "@/ledger/features/people/account-row";
import { AccountValue } from "@/ledger/features/people/account-value";
import type { Suggestion } from "@/ledger/features/people/suggested-matches";
import { useDecideSuggestion } from "@/ledger/features/people/use-decide-suggestion";
import { accountOf } from "@/ledger/queries/compose-people";
import { peopleOptions, personOf } from "@/ledger/queries/people-queries";

export function AccountSuggestion({
  suggestion: { actor, personId },
}: {
  readonly suggestion: Suggestion;
}) {
  const { data: people } = useSuspenseQuery(peopleOptions());
  const decide = useDecideSuggestion();
  const [account] = accountOf(actor, personOf(people, actor)?.name);
  if (account === undefined) {
    return null;
  }
  return (
    <>
      <AccountRow label="Same person?">
        <AccountValue account={account} />
      </AccountRow>
      <div className="mt-1.5 flex items-center gap-1.5 pl-24">
        <Button
          className="rounded-md"
          disabled={decide.isPending}
          onClick={() =>
            decide.mutate({ actor, personId, decision: "confirm" })
          }
          variant="outline"
        >
          Link
        </Button>
        <Button
          disabled={decide.isPending}
          onClick={() => decide.mutate({ actor, personId, decision: "reject" })}
          variant="ghost"
        >
          Dismiss
        </Button>
      </div>
    </>
  );
}
