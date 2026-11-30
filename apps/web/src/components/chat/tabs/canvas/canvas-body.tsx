import type { CanvasDocument } from "@avazal/schema/chat/surfaces";
import { ago } from "@avazal/ui/lib/time/time-label";
import { memberName, memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { CanvasProse } from "@/components/chat/tabs/canvas/canvas-prose";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";

export function CanvasBody({ canvas }: { readonly canvas: CanvasDocument }) {
  const { members, now } = useChatDirectory();
  return (
    <div className="flex w-170 max-w-full flex-col gap-5">
      <CanvasTitle>{canvas.title}</CanvasTitle>
      <div className="flex h-4.5 items-center gap-2 text-label leading-4.5">
        {canvas.editedBy === null ? null : (
          <>
            <ChatAvatar
              className="size-4.5"
              size="xs"
              speaker={memberSpeaker(members, canvas.editedBy)}
            />
            <span className="truncate text-ink-muted">
              {memberName(members, canvas.editedBy)}
            </span>
          </>
        )}
        {canvas.editedAt === null ? null : (
          <span className="shrink-0 text-ink-subtle">
            edited {ago(canvas.editedAt, now)}
          </span>
        )}
        <span className="flex-1" />
        <ProviderLinkOut link={canvas.link} />
      </div>
      <CanvasProse html={canvas.html} title={canvas.title} />
    </div>
  );
}
