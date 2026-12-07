import { Notice } from "@avazal/ui/components/notice/notice";
import { cn } from "@avazal/ui/lib/utils";
import { UserIcon, WarningIcon } from "@phosphor-icons/react";

export const SLACK_CONNECTION_NOTICE = {
  personal:
    "Uses your personal Slack connection. Channels won’t be notified when you add them.",
  organization:
    "Uses the organization’s Slack bot. The Avazal app will visibly join these channels.",
} as const;

export function SlackConnectionNotice({
  organization,
}: {
  readonly organization: boolean;
}) {
  return (
    <Notice
      className={cn(organization && "bg-attention-surface ring-0")}
      variant="callout"
    >
      <Notice.Icon
        className={cn(organization && "text-attention")}
        render={organization ? <WarningIcon /> : <UserIcon />}
      />
      <Notice.Text>
        {SLACK_CONNECTION_NOTICE[organization ? "organization" : "personal"]}
      </Notice.Text>
    </Notice>
  );
}
