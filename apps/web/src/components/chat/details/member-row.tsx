import type { ChatOrg, Member } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import { MemberLink } from "@/components/chat/members/member-link";
import { OrgBadge } from "@/components/chat/workspace/org-badge";
import { ContactAvatar } from "@/contacts/contact-avatar";

export function MemberRow({
  isMe,
  member,
  onRemove,
  org,
  tag,
}: {
  readonly isMe: boolean;
  readonly member: Member;
  readonly onRemove: (() => void) | null;
  readonly org: ChatOrg | null;
  readonly tag?: string;
}) {
  return (
    <List.Row className="h-11 rounded-lg px-2 focus-within:bg-alpha-4">
      <ContactAvatar
        className="rounded-md"
        email={member.externalId}
        image={member.avatarUrl}
        name={member.name}
        size={28}
      />
      <List.Content>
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
          {tag === undefined ? null : (
            <span className="shrink-0 rounded-item bg-alpha-4 px-1 font-medium text-2xs text-ink-subtle leading-3.5">
              {tag}
            </span>
          )}
        </span>
        <List.Description>
          {[member.title, org === null ? null : "external"]
            .filter(Boolean)
            .join(" · ")}
        </List.Description>
      </List.Content>
      <List.Actions className="w-30">
        {onRemove === null ? null : (
          <Button
            className="font-medium text-ink"
            onClick={onRemove}
            size="mail-sm"
            variant="line"
          >
            Remove
          </Button>
        )}
      </List.Actions>
    </List.Row>
  );
}
