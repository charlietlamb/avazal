import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { Link, useRouterState } from "@tanstack/react-router";
import { TitlebarNav } from "@/components/shell/titlebar-nav";
import { UpdateButton } from "@/components/shell/update-button";
import { sectionAtPath } from "@/settings/settings-sections";

const SEPARATOR = <span className="text-ink-ghost">/</span>;

export function SettingsTopBar() {
  const { toggleSidebar, open, isMobile } = useSidebar();
  const section = useRouterState({
    select: (state) => sectionAtPath(state.location.pathname),
  });
  return (
    <header
      className={cn(
        "titlebar titlebar-strip flex h-11 shrink-0 items-center gap-4 pr-1.5",
        open && !isMobile && "desktop:gap-0"
      )}
    >
      <TitlebarNav />
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-2 text-ink-muted text-label leading-4"
      >
        <Button
          aria-label="Toggle sidebar"
          className="-ml-1"
          onClick={toggleSidebar}
          size="mail-icon"
          variant="ghost"
        >
          <SidebarSimpleIcon />
        </Button>
        <Link className="hover:text-ink" to="/settings">
          Settings
        </Link>
        {section ? (
          <>
            {SEPARATOR}
            <span className="truncate text-ink">{section.label}</span>
          </>
        ) : null}
      </nav>
      <div className="ml-auto flex items-center">
        <UpdateButton />
      </div>
    </header>
  );
}
