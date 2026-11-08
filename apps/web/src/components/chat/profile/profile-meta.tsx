import type { MemberProfile } from "@avazal/schema/chat/api/read";
import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import { Avatar } from "@avazal/ui/components/avatar/avatar";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { presenceLook } from "@/chat/realtime/realtime-model";
import { useLivePresence } from "@/chat/realtime/use-realtime";
import { isPaused } from "@/chat/view/dnd-durations";
import { MetaLine } from "@/components/chat/profile/meta-line";
import {
  ClockIcon,
  PaletteIcon,
} from "@/components/chat/profile/profile-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import {
  offsetLabel,
  untilLabel,
  zoneCity,
} from "@/components/chat/status/status-time";
import { browserTimeZone } from "@/lib/browser-time-zone";

export function ProfileMeta({
  profile,
  self,
}: {
  readonly profile: MemberProfile;
  readonly self: boolean;
}) {
  const { now } = useChatDirectory();
  const { member } = profile;
  const presence = useLivePresence(
    self ? null : member.externalId,
    profile.presence
  );
  const myZone = browserTimeZone();
  const status = member.status;
  const look = presenceLook(presence, now);
  const paused = isPaused(presence?.dndUntil, now);
  const presenceNote =
    paused && presence?.dndUntil
      ? `notifications paused ${untilLabel(presence.dndUntil, now, myZone)}`
      : null;
  if (!status?.text && look === null && member.timeZone === null) {
    return null;
  }
  return (
    <div className="flex flex-col gap-1">
      {status === null || status.text === "" ? null : (
        <MetaLine
          icon={
            status.emoji === null ? (
              <PaletteIcon />
            ) : (
              <span className="text-xs leading-4">
                {shortcodeText(status.emoji)}
              </span>
            )
          }
          label={status.text}
          note={
            status.expiresAt === null
              ? null
              : untilLabel(status.expiresAt, now, myZone)
          }
        />
      )}
      {look === null ? null : (
        <MetaLine
          icon={<Avatar.Presence className="size-2" status={look.dot} />}
          label={look.label}
          note={presenceNote}
        />
      )}
      {member.timeZone === null ? null : (
        <MetaLine
          icon={<ClockIcon />}
          label={`${clock12(now, member.timeZone)} local time`}
          note={
            self
              ? zoneCity(member.timeZone)
              : offsetLabel(now, member.timeZone, myZone)
          }
        />
      )}
    </div>
  );
}
