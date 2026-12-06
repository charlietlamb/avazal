import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { GroupHeader } from "@/ledger/components/group-header/group-header";
import { InboxRow } from "@/ledger/features/inbox/inbox-row";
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
    <SkeletonScope>
      <div
        aria-label="Loading inbox"
        className="flex flex-col gap-0.5 px-2 pb-2"
        role="status"
      >
        <GroupHeader title="Needs you" />
        {placeholders.map((view) => (
          <InboxRow key={view.item.ask} selected={false} view={view} />
        ))}
      </div>
    </SkeletonScope>
  );
}
