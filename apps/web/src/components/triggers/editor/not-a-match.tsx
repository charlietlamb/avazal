import type { MessageRef } from "@avazal/schema/ambient/classification";
import type { PastMatchesQuery } from "@avazal/schema/ambient/triggers/past-match";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { Button } from "@avazal/ui/components/buttons/button";
import { useNotAMatch } from "@/triggers/triggers-queries";

export function NotAMatch({
  message,
  query,
  triggerId,
}: {
  readonly message: MessageRef;
  readonly query: PastMatchesQuery;
  readonly triggerId: TriggerId;
}) {
  const miss = useNotAMatch(triggerId, query);
  return (
    <Button
      className="rounded-md text-ink-body"
      onClick={() => miss(message)}
      size="compact-sm"
      variant="hairline"
    >
      Not a match
    </Button>
  );
}
