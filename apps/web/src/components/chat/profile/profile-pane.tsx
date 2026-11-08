import type { ExternalId } from "@avazal/schema/chat/ids";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { HeaderBar } from "@avazal/ui/components/header-bar/header-bar";
import { SidePane } from "@avazal/ui/components/side-pane/side-pane";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { profileSearch } from "@/chat/search/chat-search-patches";
import { isAppMember } from "@/chat/workspace/app-profile";
import { MemberPhoto } from "@/components/chat/profile/photo/member-photo";
import { ProfileActions } from "@/components/chat/profile/profile-actions";
import { ProfileBadges } from "@/components/chat/profile/profile-badges";
import { ProfileContact } from "@/components/chat/profile/profile-contact";
import { ProfileMeta } from "@/components/chat/profile/profile-meta";
import {
  type SelfDialog,
  SelfDialogs,
} from "@/components/chat/profile/self-dialogs";
import { useProfileSubject } from "@/components/chat/profile/use-profile-subject";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { AppTag } from "@/components/chat/sources/app-tag";
import { InlineError } from "@/components/errors/inline-error";
import { CloseIcon } from "@/components/icons/app-icons";

export function ProfilePane({ memberId }: { readonly memberId: ExternalId }) {
  const { me } = useChatDirectory();
  const [dialog, setDialog] = useState<SelfDialog>(null);
  const { failure, loading, profile } = useProfileSubject(memberId);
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
      <SkeletonScope loading={loading}>
        <SidePane.Body className="gap-3.5 p-5">
          <MemberPhoto
            className="aspect-square h-auto w-full max-w-85 self-center rounded-md"
            member={member}
            width={340}
          />
          <div className="flex flex-col gap-0.5">
            <p className="flex min-w-0 items-baseline gap-2">
              <span className="truncate font-semibold text-ink text-lead leading-6">
                {member.name}
              </span>
              {isAppMember(member) ? <AppTag /> : null}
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
          {failure === null ? (
            <ProfileMeta profile={profile} self={self} />
          ) : (
            <InlineError
              error={failure.error}
              onRetry={failure.retry}
              subject="this profile"
            />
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
      <SelfDialogs
        dialog={dialog}
        member={member}
        onClose={() => setDialog(null)}
      />
    </SidePane>
  );
}
