import type { BlockFrame } from "@avazal/schema/chat/messages/message";
import { LegacyStatusDot } from "@/components/chat/blocks/legacy/legacy-status-dot";
import { AttachmentSource } from "@/components/chat/files/attachment-source";

export function FrameSource({
  frame,
  source,
}: {
  readonly frame: typeof BlockFrame.Type;
  readonly source: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {frame.color === null ? null : <LegacyStatusDot color={frame.color} />}
      <AttachmentSource iconUrl={frame.iconUrl} label={source} />
    </div>
  );
}
