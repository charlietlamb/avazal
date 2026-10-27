import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { Link } from "@tanstack/react-router";
import { SETTINGS_GROUPS } from "@/settings/settings-sections";

const ROW = `flex h-7 items-center rounded-sm px-2.5 text-label text-ink-secondary leading-4 outline-none transition-colors duration-100 hover:bg-selected/60 ${FOCUS_RING} aria-[current=page]:bg-selected aria-[current=page]:font-medium aria-[current=page]:text-ink`;

export function SettingsNav() {
  return (
    <nav
      aria-label="Settings"
      className="hidden w-58 shrink-0 flex-col gap-5.5 overflow-y-auto border-border border-r px-3 py-7 sm:flex"
    >
      <span className="px-2.5 font-semibold text-ink text-title leading-5 tracking-control">
        Settings
      </span>
      {SETTINGS_GROUPS.map((group) => (
        <div className="flex flex-col gap-px" key={group.label}>
          <span className="px-2.5 pb-1.5 font-medium text-ink-faint text-xs leading-4">
            {group.label}
          </span>
          {group.items.map((item) => (
            <Link className={ROW} key={item.id} to={item.to}>
              {item.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
