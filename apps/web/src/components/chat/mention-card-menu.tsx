import type { Member } from "@avazal/schema/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import {
  CopyIcon,
  DotsThreeIcon,
  EnvelopeSimpleIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { showChatNotice } from "@/chat/chat-toasts";
import { profileSearch } from "@/chat/chat-view";
import { useEmailMember } from "@/components/chat/use-email-member";

const copyEmail = (email: string) =>
  navigator.clipboard
    .writeText(email)
    .then(() => showChatNotice("copy:Email", "Email copied"))
    .catch(() => undefined);

export function MentionCardMenu({
  className,
  member,
}: {
  readonly className: string;
  readonly member: Member;
}) {
  const navigate = useNavigate();
  const emailMember = useEmailMember();
  const { email } = member;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="More profile actions"
        className={className}
      >
        <DotsThreeIcon className="size-3.5 text-icon" weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-50 min-w-0">
        {email === null ? null : (
          <>
            <DropdownMenuItem
              disabled={emailMember.isPending}
              onClick={() => emailMember.mutate({ email, name: member.name })}
            >
              <EnvelopeSimpleIcon className={MENU_ICON} weight="bold" />
              Email
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => copyEmail(email)}>
              <CopyIcon className={MENU_ICON} weight="bold" />
              Copy email
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem
          onClick={() =>
            navigate({ to: ".", search: profileSearch(member.externalId) })
          }
        >
          <UserIcon className={MENU_ICON} weight="bold" />
          View profile
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
