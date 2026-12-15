import { AvatarStack } from "@avazal/ui/components/avatar/avatar-stack";
import { cn } from "@avazal/ui/lib/utils";
import type { ActorPerson } from "@/ledger/api/contract/person";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";

const MAX_SHOWN = 3;

export function PersonStack({
  people,
  className,
}: {
  readonly people: readonly ActorPerson[];
  readonly className?: string;
}) {
  const hidden = people.slice(MAX_SHOWN);
  return (
    <AvatarStack
      className={cn(
        "shrink *:not-first:-ml-0.75 *:rounded-sm *:shadow-[0_0_0_2px_var(--color-panel)] *:ring-0",
        className
      )}
    >
      {people.slice(0, MAX_SHOWN).map((person) => (
        <PersonAvatar key={person.id} person={person} />
      ))}
      {hidden.length > 0 ? (
        <span
          className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-avatar-gray font-medium text-[9px]/3 text-avatar-gray-foreground"
          title={hidden.map((person) => person.name).join(", ")}
        >
          {`+${hidden.length}`}
        </span>
      ) : null}
    </AvatarStack>
  );
}
