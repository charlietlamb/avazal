import { useSuspenseQuery } from "@tanstack/react-query";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { Button } from "@/ledger/components/controls/button";
import { AccountRow } from "@/ledger/features/people/account-row";
import { AccountValue } from "@/ledger/features/people/account-value";
import { useDecideSuggestion } from "@/ledger/features/people/use-decide-suggestion";
import { accountOf } from "@/ledger/queries/compose-people";
import { peopleOptions, personOf } from "@/ledger/queries/people-queries";

type Suggestion = ServerOutput<"people.suggestions">["items"][number];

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
