import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ListHeading } from "@/mail/list/list-items";

export function ThreadListHeading({
  first,
  heading,
}: {
  readonly first: boolean;
  readonly heading: ListHeading;
}) {
  return (
    <List.Heading
      className={cn(
        "items-center px-2 pb-0 text-ink-faint",
        first ? "h-7" : "h-9 pt-2"
      )}
      data-design="day-label"
    >
      <span>{heading.label}</span>
    </List.Heading>
  );
}
