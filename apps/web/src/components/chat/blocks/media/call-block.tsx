import { plural } from "@avazal/ui/lib/text/plural";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import type { AppCall } from "@/chat/app-content/app-content";
import { durationLabel } from "@/chat/messages/huddle-text";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { HeadphonesIcon } from "@/components/chat/chat-icons";
import { MediaRowCard } from "@/components/chat/media/media-row-card";

const endedLine = (call: AppCall, endedAt: Date) =>
  [
    "Ended",
    call.startedAt === null ? null : durationLabel(call.startedAt, endedAt),
    call.participants === 0
      ? null
      : plural(call.participants, "person", "people"),
  ]
    .filter(Boolean)
    .join(" · ");

const liveLine = (call: AppCall) =>
  [
    `${call.participants} in call`,
    call.startedAt === null ? null : `started ${clock12(call.startedAt)}`,
  ]
    .filter(Boolean)
    .join(" · ");

export function CallBlock({ block: { call } }: BlockProps<"call">) {
  if (call.endedAt !== null) {
    return (
      <MediaRowCard
        action={null}
        detail={endedLine(call, call.endedAt)}
        tile={<HeadphonesIcon />}
        title={call.title}
        tone="ended"
      />
    );
  }
  return (
    <MediaRowCard
      action={
        call.joinUrl === null ? null : { label: "Join", url: call.joinUrl }
      }
      detail={liveLine(call)}
      tile={<HeadphonesIcon />}
      title={call.title}
      tone="live"
    />
  );
}
