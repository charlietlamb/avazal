import { useMetaKeyLabel } from "@avazal/ui/hooks/use-meta-key-label";
import { Link } from "@tanstack/react-router";
import { keyGlyphs, keysFor } from "@/mail/keymap";

export function SidebarUser({ name }: { readonly name: string | null }) {
  const mod = useMetaKeyLabel();
  return (
    <Link
      className="mt-auto flex h-9 shrink-0 items-center gap-[9px] rounded-sm px-2 text-[13px] text-ink-secondary leading-4 hover:bg-sidebar-accent"
      to="/settings"
    >
      <span className="size-5 shrink-0 rounded-full bg-avatar-gray" />
      <span className="flex-1 truncate">{name ?? "Settings"}</span>
      <span aria-hidden className="text-[11px] text-ink-faint leading-[14px]">
        {keyGlyphs(keysFor("settings.open"), mod)}
      </span>
    </Link>
  );
}
