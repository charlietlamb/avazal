import { Link } from "@tanstack/react-router";
import { keyGlyphs, keysFor } from "@/mail/keymap";
import { mailClient } from "@/mail/mail-queries";

export function SidebarUser() {
  return (
    <Link
      className="mt-auto flex h-9 shrink-0 items-center gap-[9px] rounded-md px-2 text-[13px] text-ink-secondary leading-4 hover:bg-sidebar-accent"
      to="/settings"
    >
      <span className="size-5 shrink-0 rounded-full bg-avatar-gray" />
      <span className="flex-1 truncate">{mailClient.self.name}</span>
      <span className="text-[11px] text-ink-faint leading-[14px]">
        {keyGlyphs(keysFor("settings.open"))}
      </span>
    </Link>
  );
}
