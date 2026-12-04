import { Link } from "@tanstack/react-router";

export function TriggersCrumbs({ name }: { readonly name: string }) {
  return (
    <>
      <Link
        className="font-medium text-ink-faint hover:text-ink"
        to="/w/settings/triggers"
      >
        Triggers
      </Link>
      <span className="font-normal text-ink-subtle">/</span>
      <span className="truncate">{name}</span>
    </>
  );
}
