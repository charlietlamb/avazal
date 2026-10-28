import { Kbd } from "@avazal/ui/components/kbd";
import { Pill } from "@avazal/ui/components/pill";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { pillClass } from "@avazal/ui/lib/pill";
import { cn } from "@avazal/ui/lib/utils";
import { CalendarBlankIcon, EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { linkedSearch } from "@/chat/chat-view";
import type { CrossLink } from "@/chat/cross-link";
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
            className={pillClass(
              { variant: "inline" },
              "max-w-[min(100%,20rem)]"
            )}
            data-cross-link={link.kind}
            search={linkedSearch(link)}
            to="."
          />
        }
      >
        {icon}
        <Pill.Label className={cn(loading && "skeleton-text")}>
          {text.label}
        </Pill.Label>
        {text.detail === null ? null : (
          <Pill.Detail>
            <span className={cn(loading && "skeleton-text")}>
              {text.detail}
            </span>
          </Pill.Detail>
        )}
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
      icon={<Pill.Icon render={<EnvelopeSimpleIcon weight="bold" />} />}
      link={link}
      text={useMailThreadText(link)}
    />
  );
}

function CalendarEventPill({ link }: { readonly link: EventLink }) {
  return (
    <CrossLinkPillView
      icon={<Pill.Icon render={<CalendarBlankIcon weight="bold" />} />}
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
