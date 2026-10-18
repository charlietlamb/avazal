import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import { openThreadQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/use-mail-route";
import { breadcrumbFor, viewById } from "@/mail/views";

export function MailTopBar() {
  const { view, threadId } = useMailRoute();
  const { toggleSidebar } = useSidebar();
  const { data: thread } = useQuery(openThreadQuery(threadId));
  const crumbs = [
    ...breadcrumbFor(viewById(view)),
    ...(thread ? [thread.subject] : []),
  ];
  return (
    <header className="flex h-11 shrink-0 items-center justify-between pr-1.5">
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-2 text-[13px] leading-4"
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
        {crumbs.map((crumb, index) => (
          <Fragment key={crumb}>
            {index > 0 ? <span className="text-ink-ghost">/</span> : null}
            <span
              className={cn(
                "truncate",
                index === crumbs.length - 1 && thread
                  ? "text-ink"
                  : "text-ink-muted"
              )}
            >
              {crumb}
            </span>
          </Fragment>
        ))}
      </nav>
      <span className="shrink-0 text-ink-muted text-xs leading-4">
        Synced just now
      </span>
    </header>
  );
}
