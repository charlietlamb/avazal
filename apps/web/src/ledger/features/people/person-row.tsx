import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Person } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { describeEvent } from "@/ledger/features/people/describe-event";
import { PersonLatest } from "@/ledger/features/people/person-latest";
import { lastSeen } from "@/ledger/lib/format-time";

const PEOPLE_COLUMN = {
  name: "min-w-0 w-50 shrink",
  sources:
    "w-20 shrink-0 overflow-clip max-lg:min-w-0 max-lg:shrink max-lg:grow max-lg:basis-0",
  latest: "min-w-0 grow basis-0 max-lg:hidden",
  chain: "w-24 shrink-0 max-xl:hidden",
  active: "w-14 shrink-0 text-right",
} as const;

export function PersonRow({ person }: { readonly person: Person }) {
  const ticket = person.latest && describeEvent(person.latest).ticket;
  return (
    <Link
      className="flex h-10 shrink-0 items-center gap-2.5 rounded-compact px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
      params={{ personId: person.id }}
      to="/people/$personId"
    >
      <PersonAvatar
        className={cn(
          "text-[9px]/3",
          person.team &&
            !person.image &&
            "shadow-[0_0_0_1.5px_var(--color-panel)]"
        )}
        person={person}
      />
      <TruncatedText
        className={cn(
          PEOPLE_COLUMN.name,
          "font-medium text-ink text-label/4.5"
        )}
      >
        {person.name}
      </TruncatedText>
      <span
        className={cn(
          PEOPLE_COLUMN.sources,
          "flex items-center gap-2.5 text-icon"
        )}
      >
        {person.accounts.map((account) => (
          <SourceIcon key={account.key} kind={account.kind} size={12} />
        ))}
      </span>
      <span className={cn(PEOPLE_COLUMN.latest, "flex")}>
        {person.latest && <PersonLatest latest={person.latest} />}
      </span>
      <span
        className={cn(
          PEOPLE_COLUMN.chain,
          "truncate font-mono text-ink-muted text-xs/4"
        )}
      >
        {ticket}
      </span>
      <span
        className={cn(
          PEOPLE_COLUMN.active,
          "font-mono text-ink-faint text-xs/4"
        )}
      >
        {person.lastSeenAt ? lastSeen(person.lastSeenAt) : null}
      </span>
    </Link>
  );
}
