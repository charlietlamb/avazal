import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { Link } from "@tanstack/react-router";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function PostElsewhere({
  triggerId,
}: {
  readonly triggerId: TriggerId;
}) {
  const { paths } = useTriggersBackend();
  return (
    <Link
      className={buttonVariants({
        className: "self-start px-3 text-ink-body text-xs",
        size: "mail",
        variant: "ghost",
      })}
      params={{ triggerId }}
      search={{ detailed: true }}
      to={paths.trigger}
    >
      Post elsewhere
    </Link>
  );
}
