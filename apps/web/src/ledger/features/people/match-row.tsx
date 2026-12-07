import type { Person } from "@/ledger/api/contract/person";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { Button } from "@/ledger/components/controls/button";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { matchEvidence } from "@/ledger/features/people/match-evidence";
import { useDecideSuggestion } from "@/ledger/features/people/use-decide-suggestion";

type Suggestion = ServerOutput<"people.suggestions">["items"][number];

const AVATAR = "text-[9px]/3 shadow-[0_0_0_1.5px_var(--color-panel)]";

function Side({ person }: { readonly person: Person }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-icon">
      <TruncatedText className="font-medium text-ink text-label/4.5">
        {person.name}
      </TruncatedText>
      {person.accounts.map((account) => (
        <SourceIcon key={account.key} kind={account.kind} size={12} />
      ))}
    </span>
  );
}

export function MatchRow({
  suggestion,
  account,
  person,
}: {
  readonly suggestion: Suggestion;
  readonly account: Person;
  readonly person: Person;
}) {
  const decide = useDecideSuggestion();
  const choose = (decision: "confirm" | "reject") =>
    decide.mutate({
      actor: suggestion.actor,
      personId: suggestion.personId,
      decision,
    });
  return (
    <div className="flex h-10 shrink-0 items-center gap-2.5 rounded-[7px] px-2">
      <span className="flex shrink-0 -space-x-1">
        <PersonAvatar className={AVATAR} person={person} />
        <PersonAvatar className={AVATAR} person={account} />
      </span>
      <span className="flex min-w-0 max-w-1/2 shrink-0 items-center gap-2">
        <Side person={person} />
        <span className="shrink-0 text-ink-faint text-label/4.5">and</span>
        <Side person={account} />
      </span>
      <TruncatedText className="min-w-0 shrink grow basis-0 text-ink-muted text-label/4.5">
        {matchEvidence(suggestion.method).join(" · ")}
      </TruncatedText>
      <span className="flex shrink-0 items-center gap-1.5">
        <Button
          disabled={decide.isPending}
          onClick={() => choose("reject")}
          variant="ghost"
        >
          Not the same
        </Button>
        <Button
          className="rounded-md"
          disabled={decide.isPending}
          onClick={() => choose("confirm")}
          variant="outline"
        >
          Link
        </Button>
      </span>
    </div>
  );
}
