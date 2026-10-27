import type { ChatOrg, Member } from "@avazal/schema/chat";
import { Button } from "@avazal/ui/components/button";
import { MemberLink } from "@/components/chat/member-link";
import { OrgBadge } from "@/components/chat/org-badge";
import { ContactAvatar } from "@/components/mail/contact-avatar";

export function MemberRow({
  isMe,
  member,
  onRemove,
  org,
}: {
  readonly isMe: boolean;
  readonly member: Member;
  readonly onRemove: (() => void) | null;
  readonly org: ChatOrg | null;
}) {
  return (
    <div className="group flex h-11 shrink-0 items-center gap-2.5 rounded-lg px-2 focus-within:bg-alpha-4 hover:bg-alpha-4">
      <ContactAvatar
        className="rounded-md"
        email={member.externalId}
        image={member.avatarUrl}
        name={member.name}
        size="md"
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <MemberLink
            className="truncate font-medium text-ink text-label leading-5"
            memberId={member.externalId}
          >
            {member.name}
          </MemberLink>
          {isMe ? (
            <span className="text-ink-subtle text-label leading-5">(you)</span>
          ) : null}
          {org === null ? null : <OrgBadge org={org} size="sm" />}
        </span>
        <span className="truncate text-ink-faint text-xs">
          {[member.title, org === null ? null : "external"]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <div className="flex w-30 shrink-0 justify-end">
        {onRemove === null ? null : (
          <Button
            className="font-medium text-ink opacity-0 pointer-coarse:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
            onClick={onRemove}
            size="mail-sm"
            variant="line"
          >
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}
