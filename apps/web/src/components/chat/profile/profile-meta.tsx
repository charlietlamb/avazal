import type { MemberProfile } from "@avazal/schema/chat-api";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { agoLabel, chatClock } from "@/chat/chat-time";
import { shortcodeText } from "@/chat/emoji";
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
import { localTimeZone } from "@/components/chat/status/zoned-time";

function MetaLine({
  icon,
  label,
  note,
}: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly note: string | null;
}) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-label">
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
  const { member, presence } = profile;
  const myZone = localTimeZone();
  const status = member.status;
  const away = presence?.state === "away";
  const paused = isPaused(presence?.dndUntil, now);
  const presenceNote =
    paused && presence?.dndUntil
      ? `notifications paused ${untilLabel(presence.dndUntil, now, myZone)}`
      : null;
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
      {presence === null || presence.state === "unknown" ? null : (
        <MetaLine
          icon={
            <span
              className={cn(
                "size-2 rounded-sm",
                away ? "bg-ink-ghost" : "bg-success"
              )}
            />
          }
          label={away ? "Away" : "Active"}
          note={
            presenceNote ??
            (self ? null : `checked ${agoLabel(presence.checkedAt, now)}`)
          }
        />
      )}
      {member.timeZone === null ? null : (
        <MetaLine
          icon={<ClockIcon />}
          label={`${chatClock(now, member.timeZone)} local time`}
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
