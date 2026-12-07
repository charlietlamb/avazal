import { Link } from "@tanstack/react-router";
import { useTriggersBackend } from "@/triggers/triggers-backend";

export function TriggersCrumbs({ name }: { readonly name: string }) {
  const { paths } = useTriggersBackend();
  return (
    <>
      <Link
        className="font-medium text-ink-faint hover:text-ink"
        to={paths.list}
      >
        Triggers
      </Link>
      <span className="font-normal text-ink-subtle">/</span>
      <span className="truncate">{name}</span>
    </>
  );
}
