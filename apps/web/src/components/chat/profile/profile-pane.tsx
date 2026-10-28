import type { Member } from "@avazal/schema/chat";
import type { ExternalId } from "@avazal/schema/chat-ids";
import { HeaderBar } from "@avazal/ui/components/header-bar";
import { IconButton } from "@avazal/ui/components/icon-button";
import { SidePane } from "@avazal/ui/components/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { externalOrg, orgsById } from "@/chat/channel-admin";
import { profileSearch } from "@/chat/chat-view";
import { useDirectoryBackend } from "@/chat/directory-backend";
import { profileQuery } from "@/chat/directory-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { placeholderProfile } from "@/components/chat/directory/directory-placeholders";
import { OrgBadge } from "@/components/chat/org-badge";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { MemberPhoto } from "@/components/chat/profile/member-photo";
import { ProfileActions } from "@/components/chat/profile/profile-actions";
import { ProfileContact } from "@/components/chat/profile/profile-contact";
import { ProfileMeta } from "@/components/chat/profile/profile-meta";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { InlineError } from "@/components/errors/inline-error";
import { CloseIcon } from "@/components/mail/nav-icons";

type ProfileDialog = "status" | "edit" | null;

const accountNote = (member: Member) => {
  if (member.deleted) {
    return "Deactivated account";
  }
  if (member.guest) {
    return "Guest";
  }
  return member.admin ? "Workspace admin" : null;
};

function ProfileBadges({ member }: { readonly member: Member }) {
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

export function ProfilePane({ memberId }: { readonly memberId: ExternalId }) {
  const backend = useDirectoryBackend();
  const { me, members, workspaceId } = useChatDirectory();
  const [dialog, setDialog] = useState<ProfileDialog>(null);
  const query = useQuery(profileQuery(backend, workspaceId, memberId));
  const placeholder = placeholderProfile(memberId);
  const profile = query.data ?? {
    ...placeholder,
    member: members.get(memberId) ?? placeholder.member,
  };
  const { member } = profile;
  const self = memberId === me;
  return (
    <SidePane aria-label="Profile">
      <SidePane.Header size="pane">
        <HeaderBar.Title className="flex-1">Profile</HeaderBar.Title>
        <IconButton
          aria-label="Close profile"
          className="[&_svg]:size-3.5"
          nativeButton={false}
          render={<Link search={profileSearch(null)} to="." />}
          size="lg"
          variant="toolbar"
        >
          <CloseIcon />
        </IconButton>
      </SidePane.Header>
      <SkeletonScope loading={query.isPending}>
        <SidePane.Body className="gap-3.5 p-5 pt-1">
          <MemberPhoto
            className="aspect-square h-auto w-full max-w-85 self-center rounded-md"
            member={member}
          />
          <div className="flex flex-col gap-0.5">
            <p className="flex min-w-0 items-baseline gap-2">
              <span className="truncate font-semibold text-ink text-lead leading-6">
                {member.name}
              </span>
              {member.pronouns === null ? null : (
                <span className="shrink-0 text-ink-faint text-label">
                  {member.pronouns}
                </span>
              )}
            </p>
            {member.title === null ? null : (
              <p className="truncate text-ink-body text-label">
                {member.title}
              </p>
            )}
            <ProfileBadges member={member} />
          </div>
          {query.isError ? (
            <InlineError
              error={query.error}
              onRetry={() => query.refetch().catch(() => undefined)}
              subject="this profile"
            />
          ) : (
            <ProfileMeta profile={profile} self={self} />
          )}
          <ProfileActions
            member={member}
            onEditProfile={() => setDialog("edit")}
            onSetStatus={() => setDialog("status")}
            self={self}
          />
          <ProfileContact member={member} />
        </SidePane.Body>
      </SkeletonScope>
      <StatusDialog
        onClose={() => setDialog(null)}
        open={dialog === "status"}
        status={member.status}
      />
      {dialog === "edit" ? (
        <EditProfileDialog member={member} onClose={() => setDialog(null)} />
      ) : null}
    </SidePane>
  );
}
