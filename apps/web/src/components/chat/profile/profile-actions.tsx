import type { Member } from "@avazal/schema/chat";
import { cn } from "@avazal/ui/lib/utils";
import { useOpenDirectMessage } from "@/components/chat/new-message/use-open-dm";
import {
  EditIcon,
  MessageIcon,
  SmileIcon,
} from "@/components/chat/profile/profile-icons";
import { ProfileMoreMenu } from "@/components/chat/profile/profile-more-menu";

export const PROFILE_BUTTON =
  "flex h-7.5 flex-1 items-center justify-center gap-1.5 rounded-control font-medium text-ink text-label shadow-line outline-none hover:bg-chip focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50 data-popup-open:bg-chip";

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
  const open = useOpenDirectMessage();
  return (
    <div className="flex gap-2">
      {self ? (
        <>
          <button
            className={PROFILE_BUTTON}
            onClick={onSetStatus}
            type="button"
          >
            <SmileIcon className="text-icon" />
            Set a status
          </button>
          <button
            className={cn(PROFILE_BUTTON, "bg-chip")}
            onClick={onEditProfile}
            type="button"
          >
            <EditIcon className="text-ink-secondary" />
            Edit profile
          </button>
        </>
      ) : (
        <button
          className={PROFILE_BUTTON}
          disabled={open.isPending}
          onClick={() => open.mutate([member.externalId])}
          type="button"
        >
          <MessageIcon className="text-icon" />
          Message
        </button>
      )}
      <ProfileMoreMenu member={member} />
    </div>
  );
}
