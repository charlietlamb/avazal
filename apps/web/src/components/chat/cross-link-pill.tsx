import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { linkedSearch } from "@/chat/chat-view";
import type { CrossLink } from "@/chat/cross-link";
import {
  inlinePillClass,
  PILL_ICON,
  PillLabel,
} from "@/components/chat/inline-pill";
import {
  type CrossLinkText,
  type EventLink,
  type MailLink,
  useCalendarEventText,
  useMailThreadText,
} from "@/components/chat/use-cross-link-text";

function CrossLinkPillView({
  icon,
  link,
  text,
}: {
  readonly icon: ReactNode;
  readonly link: CrossLink;
  readonly text: CrossLinkText;
}) {
  const loading = text.kind === "loading";
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            aria-busy={loading || undefined}
            className={cn(inlinePillClass(), "max-w-80")}
            data-cross-link={link.kind}
            search={linkedSearch(link)}
            to="."
          />
        }
      >
        {icon}
        <PillLabel
          className={cn(loading && "skeleton-text")}
          detail={
            text.detail === null ? null : (
              <span className={cn(loading && "skeleton-text")}>
                {text.detail}
              </span>
            )
          }
        >
          {text.label}
        </PillLabel>
      </TooltipTrigger>
      <TooltipContent align="start" side="bottom">
        Open in side pane
        <Kbd>↵</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

function MailThreadPill({ link }: { readonly link: MailLink }) {
  return (
    <CrossLinkPillView
      icon={<EnvelopeSimpleIcon className={PILL_ICON} weight="bold" />}
      link={link}
      text={useMailThreadText(link)}
    />
  );
}

function CalendarEventPill({ link }: { readonly link: EventLink }) {
  return (
    <CrossLinkPillView
      icon={<CalendarBlankIcon className={PILL_ICON} weight="bold" />}
      link={link}
      text={useCalendarEventText(link)}
    />
  );
}

export function CrossLinkPill({ link }: { readonly link: CrossLink }) {
  return link.kind === "mail-thread" ? (
    <MailThreadPill link={link} />
  ) : (
    <CalendarEventPill link={link} />
  );
}
