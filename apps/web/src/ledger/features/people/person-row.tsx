import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { Person } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { lastSeen } from "@/ledger/lib/format-time";

export function PersonRow({ person }: { readonly person: Person }) {
  return (
    <Link
      className="flex h-10 shrink-0 items-center gap-2.5 rounded-[7px] px-2 outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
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
      <TruncatedText className="w-57.5 shrink font-medium text-ink text-label/4.5">
        {person.name}
      </TruncatedText>
      <span className="flex min-w-0 shrink grow basis-0 items-center gap-2.5 text-icon">
        {person.accounts.map((account) => (
          <SourceIcon key={account.key} kind={account.kind} size={12} />
        ))}
      </span>
      <span className="w-14 shrink-0 text-right font-mono text-ink-faint text-xs/4">
        {person.lastSeenAt ? lastSeen(person.lastSeenAt) : null}
      </span>
    </Link>
  );
}
