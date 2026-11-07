import type { Member } from "@avazal/schema/chat/chat";
import { Button } from "@avazal/ui/components/buttons/button";
import { isAppMember } from "@/chat/workspace/app-profile";
import { useOpenDirectMessage } from "@/components/chat/new-message/use-open-dm";
import {
  EditIcon,
  MessageIcon,
  SmileIcon,
} from "@/components/chat/profile/profile-icons";
import { ProfileMoreMenu } from "@/components/chat/profile/profile-more-menu";

export function ProfileActions({
  member,
  onEditProfile,
  onSetStatus,
  self,
}: {
  readonly member: Member;
  readonly onEditProfile: () => void;
  readonly onSetStatus: () => void;
  readonly self: boolean;
}) {
  const open = useOpenDirectMessage("toast");
  return (
    <div className="flex gap-2">
      {self ? (
        <>
          <Button
            className="flex-1"
            onClick={onSetStatus}
            size="compact-lg"
            variant="hairline-chip"
          >
            <SmileIcon className="text-icon" />
            Set a status
          </Button>
          <Button
            className="flex-1 bg-chip"
            onClick={onEditProfile}
            size="compact-lg"
            variant="hairline-chip"
          >
            <EditIcon className="text-ink-secondary" />
            Edit profile
          </Button>
        </>
      ) : null}
      {self || isAppMember(member) ? null : (
        <Button
          className="flex-1"
          disabled={open.isPending}
          onClick={() => open.mutate([member.externalId])}
          size="compact-lg"
          variant="hairline-chip"
        >
          <MessageIcon className="text-icon" />
          Message
        </Button>
      )}
      <ProfileMoreMenu member={member} />
    </div>
  );
}
