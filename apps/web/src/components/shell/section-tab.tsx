import { cn } from "@avazal/ui/lib/utils";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { MouseEvent, ReactNode } from "react";
import { MailLink } from "@/components/mail/mail-link";
import {
  CalendarIcon,
  CloseIcon,
  DraftsIcon,
  ScheduledIcon,
} from "@/components/mail/nav-icons";
import {
  ACTIVE_TAB,
  TAB,
  TAB_CLOSE,
  TAB_TITLE,
} from "@/components/shell/tab-styles";
import { sectionTarget } from "@/mail/section-tabs";
import type { Section } from "@/mail/thread-tabs";

export const SECTIONS: Record<
  Section,
  { readonly icon: ReactNode; readonly label: string }
> = {
  drafts: { icon: <DraftsIcon />, label: "Drafts" },
  scheduled: { icon: <ScheduledIcon />, label: "Scheduled" },
  rescue: {
    icon: <ShieldCheckIcon className="size-3.5" weight="fill" />,
    label: "Possibly not spam",
  },
  calendar: { icon: <CalendarIcon />, label: "Calendar" },
};

const LINK =
  "flex h-full min-w-0 flex-1 items-center gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:shrink-0 [&_svg]:text-icon";

export function SectionTab({
  active,
  onClose,
  section,
}: {
  readonly active: boolean;
  readonly onClose: (event: MouseEvent<HTMLElement>) => void;
  readonly section: Section;
}) {
  const { icon, label } = SECTIONS[section];
  const body = (
    <>
      {icon}
      <span className={TAB_TITLE}>{label}</span>
    </>
  );
  return (
    <li
      className={cn(TAB, active && ACTIVE_TAB)}
      data-design="section-tab"
      onAuxClick={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          onClose(event);
        }
      }}
    >
      {section === "calendar" ? (
        <Link
          aria-current={active ? "page" : undefined}
          className={LINK}
          to="/calendar"
        >
          {body}
        </Link>
      ) : (
        <MailLink
          aria-current={active ? "page" : undefined}
          className={LINK}
          go={sectionTarget(section)}
        >
          {body}
        </MailLink>
      )}
      <button
        aria-label={`Close ${label}`}
        className={cn(
          TAB_CLOSE,
          active
            ? "flex"
            : "hidden group-focus-within/tab:flex group-hover/tab:flex"
        )}
        data-tab-close=""
        onClick={onClose}
        type="button"
      >
        <CloseIcon />
      </button>
    </li>
  );
}
