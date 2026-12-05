import { useSuspenseQuery } from "@tanstack/react-query";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { sessionOptions } from "@/ledger/queries/settings-queries";

export function SidebarUser() {
  const { data: session } = useSuspenseQuery(sessionOptions());
  return (
    <div className="mt-0.5 flex h-10 shrink-0 items-center gap-2.5 px-2">
      <PersonAvatar person={session.person} />
      <span className="font-medium text-ink-body text-label/4.5">
        {session.person.name}
      </span>
    </div>
  );
}
