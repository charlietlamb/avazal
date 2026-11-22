import type { Member } from "@avazal/schema/chat/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import {
  CopyIcon,
  DotsThreeIcon,
  EnvelopeSimpleIcon,
  UserIcon,
} from "@phosphor-icons/react";
import { useNavigate } from "@tanstack/react-router";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { copyWithNotice } from "@/components/chat/feedback/chat-toasts";
import { useEmailMember } from "@/components/chat/members/use-email-member";
import { useWorkspaceFeatures } from "@/workspace-features/use-workspace-features";

const copyEmail = (email: string) =>
  copyWithNotice("copy:Email", "Email copied", email);

export function MentionCardMenu({
  className,
  member,
}: {
  readonly className: string;
  readonly member: Member;
}) {
  const navigate = useNavigate();
  const emailMember = useEmailMember();
  const { gmail } = useWorkspaceFeatures();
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
            {gmail ? (
              <DropdownMenuItem
                disabled={emailMember.isPending}
                onClick={() => emailMember.mutate({ email, name: member.name })}
              >
                <EnvelopeSimpleIcon className={MENU_ICON} weight="bold" />
                Email
              </DropdownMenuItem>
            ) : null}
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
