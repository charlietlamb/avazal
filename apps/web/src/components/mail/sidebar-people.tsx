import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { useQuery } from "@tanstack/react-query";
import { SidebarPerson } from "@/components/mail/sidebar-person";
import { inboxQuery } from "@/mail/mail-queries";
import { groupPeople, personOf } from "@/mail/sidebar-people";

const NEEDS_REPLY = { tab: "needs_reply" } as const;

export function SidebarPeople({
  now,
  threadId,
}: {
  readonly now: Date;
  readonly threadId: string | null;
}) {
  const threads = useQuery(inboxQuery(NEEDS_REPLY)).data?.threads ?? [];
  const people = groupPeople(threads);
  const open = personOf(people, threadId);
  if (people.length === 0) {
    return null;
  }
  return (
    <section aria-label="People" className="flex flex-col gap-px">
      <p className="flex h-7 items-center px-2 font-medium text-ink-faint text-xs leading-4">
        People
      </p>
      <SidebarMenu>
        {people.map((person) => (
          <SidebarPerson
            expanded={person === open}
            key={person.email}
            now={now}
            person={person}
            threadId={threadId}
          />
        ))}
      </SidebarMenu>
    </section>
  );
}
