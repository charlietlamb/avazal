import { cn } from "@avazal/ui/lib/utils";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import {
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
} from "@/components/mail/nav-icons";
import { type MailView, matchView } from "@/mail/mail-view";

interface Home {
  readonly icon: ReactNode;
  readonly label: string;
}

const homeOf = (view: MailView): Home =>
  matchView<Home>(view, {
    tab: () => ({ icon: <InboxIcon />, label: "Inbox" }),
    label: () => ({ icon: <InboxIcon />, label: "Inbox" }),
    folder: (folder) =>
      folder === "drafts"
        ? { icon: <DraftsIcon />, label: "Drafts" }
        : {
            icon: <ShieldCheckIcon className="size-3.5" weight="fill" />,
            label: "Possibly not spam",
          },
    scheduled: () => ({ icon: <ScheduledIcon />, label: "Scheduled" }),
  });

export function HomeTab({
  active,
  view,
}: {
  readonly active: boolean;
  readonly view: MailView;
}) {
  const home = homeOf(view);
  return (
    <MailLink
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-md bg-tab pr-2.5 pl-2 text-ink-muted text-label leading-4 outline-none transition-surface hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:text-icon",
        active &&
          "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:bg-tab-active hover:text-ink [&_svg]:text-ink"
      )}
      data-design="home-tab"
      go={{ thread: undefined }}
    >
      {home.icon}
      {home.label}
    </MailLink>
  );
}
