import { Link } from "@tanstack/react-router";

const LINK =
  "flex h-[26px] items-center rounded-md px-2.5 text-[13px] text-ink-muted leading-4 hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink";

export function SettingsNav() {
  return (
    <nav aria-label="Settings" className="flex items-center gap-1">
      <Link activeOptions={{ exact: true }} className={LINK} to="/settings">
        General
      </Link>
      <Link className={LINK} to="/settings/members">
        Members
      </Link>
      <Link className={LINK} to="/settings/labels">
        Labels
      </Link>
      <Link className={LINK} to="/settings/drafts">
        Drafts
      </Link>
    </nav>
  );
}
