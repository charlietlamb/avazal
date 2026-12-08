import { Notice } from "@avazal/ui/components/notice/notice";
import { cn } from "@avazal/ui/lib/utils";
import { LockSimpleIcon, WarningIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import type { Editing } from "@/ledger/features/sources/target-tabs";

const SLACK_ALERT = {
  personal: {
    title: "Uses your personal Slack connection",
    body: "Channels won’t be notified when you add them.",
  },
  organization: {
    title: "Uses the organization’s Slack bot",
    body: "The Avazal app visibly joins each channel you add.",
  },
} as const satisfies Record<Editing, { title: string; body: string }>;

export function SlackNotice({
  via,
  title,
  children,
  className,
}: {
  readonly via: Editing;
  readonly title?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  const warn = via === "organization";
  return (
    <Notice
      className={cn(
        warn && "bg-attention-surface ring-attention/25",
        title === undefined && "items-center self-start py-1.5",
        className
      )}
      variant="callout"
    >
      <Notice.Icon
        className={cn(warn && "text-attention", title === undefined && "mt-0")}
        render={warn ? <WarningIcon /> : <LockSimpleIcon />}
      />
      <Notice.Body>
        {title === undefined ? null : (
          <Notice.Title className={cn(warn && "text-attention")}>
            {title}
          </Notice.Title>
        )}
        <Notice.Text className={cn(title === undefined && "text-ink-body")}>
          {children}
        </Notice.Text>
      </Notice.Body>
    </Notice>
  );
}

export function SlackAlert({ via }: { readonly via: Editing }) {
  return (
    <SlackNotice title={SLACK_ALERT[via].title} via={via}>
      {SLACK_ALERT[via].body}
    </SlackNotice>
  );
}
