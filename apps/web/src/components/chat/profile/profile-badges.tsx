import type { Member } from "@avazal/schema/chat/chat";
import { externalOrg, orgsById } from "@/chat/channels/channel-admin";
import { isAppMember } from "@/chat/workspace/app-profile";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { OrgBadge } from "@/components/chat/workspace/org-badge";

const accountNote = (member: Member) => {
  if (member.deleted) {
    return isAppMember(member) ? "Removed app" : "Deactivated account";
  }
  if (member.guest) {
    return "Guest";
  }
  return member.admin ? "Workspace admin" : null;
};

export function ProfileBadges({ member }: { readonly member: Member }) {
  const { orgs } = useChatDirectory();
  const org = externalOrg(member, orgsById(orgs));
  const home = orgs.find((entry) => entry.isHome) ?? null;
  const external =
    org !== null ||
    (home !== null &&
      member.orgExternalId !== null &&
      member.orgExternalId !== home.externalId);
  const note = accountNote(member);
  if (!external && note === null) {
    return null;
  }
  return (
    <p
      className="flex min-w-0 items-center gap-1.5 pt-1"
      data-profile-badges=""
    >
      {org === null ? null : <OrgBadge org={org} size="sm" />}
      {external ? (
        <span className="text-ink-faint text-xs">External</span>
      ) : null}
      {note === null ? null : (
        <span className="text-ink-faint text-xs">{note}</span>
      )}
    </p>
  );
}
