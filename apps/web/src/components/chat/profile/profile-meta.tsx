import type { MemberProfile } from "@avazal/schema/chat-api";
import { browserTimeZone } from "@avazal/schema/zoned-time";
import { Avatar } from "@avazal/ui/components/avatar";
import { clock12 } from "@avazal/ui/lib/time-label";
import type { ReactNode } from "react";
import { shortcodeText } from "@/chat/emoji";
import { presenceLook } from "@/chat/realtime-model";
import { useLivePresence } from "@/chat/use-realtime";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  ClockIcon,
  PaletteIcon,
} from "@/components/chat/profile/profile-icons";
import { isPaused } from "@/components/chat/status/dnd-durations";
import {
  offsetLabel,
  untilLabel,
  zoneCity,
} from "@/components/chat/status/status-time";

function MetaLine({
  icon,
  label,
  note,
  row,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly note: string | null;
  readonly row: 1 | 2 | 3;
}) {
  return (
    <p
      className="flex min-w-0 items-center gap-2 text-label"
      style={{ gridRow: row }}
    >
      <span className="flex w-3.5 shrink-0 justify-center text-icon">
        {icon}
      </span>
      <span className="truncate text-ink-body">{label}</span>
      {note === null ? null : (
        <span className="shrink-0 text-ink-faint">{note}</span>
      )}
    </p>
  );
}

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
  return (
    <div className="grid h-17 grid-rows-3 gap-1">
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
          row={1}
        />
      )}
      {look === null ? null : (
        <MetaLine
          icon={<Avatar.Presence className="size-2" status={look.dot} />}
          label={look.label}
          note={presenceNote}
          row={2}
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
          row={3}
        />
      )}
    </div>
  );
}
