import { cn } from "@avazal/ui/lib/utils";
import type { PersonRef } from "@/api/contract/person";
import { PersonAvatar } from "@/components/person-avatar/person-avatar";

export function PersonStack({
  people,
  className,
}: {
  readonly people: readonly PersonRef[];
  readonly className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center *:not-first:-ml-0.75 *:shadow-[0_0_0_2px_var(--color-panel)]",
        className
      )}
    >
      {people.map((person) => (
        <PersonAvatar key={person.id} person={person} />
      ))}
    </div>
  );
}
