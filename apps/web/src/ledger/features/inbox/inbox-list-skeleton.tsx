import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { InboxGroup } from "@/ledger/features/inbox/inbox-group";
import type { InboxView } from "@/ledger/queries/compose-inbox";

const PLACEHOLDER_TITLES = [
  "Rate-limit Slack backfill per org",
  "Can Globex get the export fix this week?",
  "Can you check the Acme webhook retries?",
  "Does the export fix cover scheduled exports?",
  "Is the SOC 2 report ready for Northwind?",
] as const;

const asker = { id: "placeholder", name: "Maya" };

const placeholders: readonly InboxView[] = PLACEHOLDER_TITLES.map(
  (title, index) => ({
    asker,
    cause: undefined,
    face: { kind: "person", person: asker },
    placeKind: "slack",
    item: {
      ask: `ask_placeholder${index}`,
      kind: "reply",
      stage: "needsYou",
      shownAs: "reply",
      title,
      asker: { actor: "placeholder" },
      lastAskedAt: new Date(0).toISOString(),
      reason: "mention",
      place: { source: "slack", name: "#support" },
      unread: true,
    },
  })
);

export function InboxListSkeleton() {
  return (
    <SkeletonScope label="Loading inbox">
      <InboxGroup
        group={{ group: "needsYou", views: placeholders }}
        open={undefined}
      />
    </SkeletonScope>
  );
}
