import { Button } from "@/ledger/components/controls/button";
import { useLinkDecision } from "@/ledger/features/suggestions/use-link-decision";
import type {
  LinkDecision,
  Suggestion,
} from "@/ledger/queries/suggestion-queries";

export function SuggestionActions({
  suggestion,
}: {
  readonly suggestion: Suggestion;
}) {
  const { choose, pending } = useLinkDecision();
  const decide = (decision: LinkDecision, title: string) =>
    choose({ decision, links: [suggestion.decide], restore: "undo", title });
  return (
    <div className="flex shrink-0 gap-0.5 opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100">
      <Button
        aria-label={`Link ${suggestion.key}`}
        className="h-6 px-2 text-ink"
        disabled={pending}
        onClick={() => decide("confirm", `Linked ${suggestion.key}`)}
        variant="ghost"
      >
        Link
      </Button>
      <Button
        aria-label={`Dismiss ${suggestion.key}`}
        className="h-6 px-2"
        disabled={pending}
        onClick={() => decide("reject", `Dismissed ${suggestion.key}`)}
        variant="ghost"
      >
        Dismiss
      </Button>
    </div>
  );
}
