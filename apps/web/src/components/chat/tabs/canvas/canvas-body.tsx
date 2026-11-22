import type { CanvasDocument } from "@avazal/schema/chat/surfaces";
import { highlightCodeIn } from "@avazal/ui/lib/text/code-highlight";
import { ago } from "@avazal/ui/lib/time/time-label";
import { useMemo } from "react";
import { memberName, memberSpeaker } from "@/chat/directory/chat-directory";
import { canvasFragment } from "@/chat/surfaces/canvas-html";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";

const PROSE = [
  "flex flex-col gap-5 text-ink-body text-message leading-6",
  "[&_a]:text-brand-text [&_a]:underline [&_a]:underline-offset-2",
  "[&_h1]:pt-2 [&_h1]:font-semibold [&_h1]:text-ink [&_h1]:text-xl",
  "[&_h2]:font-semibold [&_h2]:text-ink [&_h2]:text-lg [&_h2]:leading-6.5 [&_h2:not(:last-child)]:-mb-2.5",
  "[&_h3]:pt-1 [&_h3]:font-semibold [&_h3]:text-ink [&_h3]:text-label",
  "[&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5.5 [&_li]:marker:text-ink-faint",
  "[&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-1.5 [&_ol]:pl-5",
  "[&_li[data-check]]:-ml-5.5 [&_li[data-check]]:flex [&_li[data-check]]:list-none [&_li[data-check]]:items-center [&_li[data-check]]:gap-2.5",
  "[&_li[data-check=done]]:text-ink-faint [&_li[data-check=done]]:line-through",
  "[&_[data-checkbox]]:flex [&_[data-checkbox]]:size-4 [&_[data-checkbox]]:shrink-0 [&_[data-checkbox]]:items-center [&_[data-checkbox]]:justify-center [&_[data-checkbox]]:rounded-tile [&_[data-checkbox]]:inset-ring [&_[data-checkbox]]:inset-ring-[1.5px] [&_[data-checkbox]]:inset-ring-edge",
  "[&_li[data-check=done]_[data-checkbox]]:bg-brand [&_li[data-check=done]_[data-checkbox]]:inset-ring-0",
  "[&_[data-checkbox]_svg]:size-2.5 [&_[data-checkbox]_svg]:fill-none [&_[data-checkbox]_svg]:stroke-primary-foreground [&_[data-checkbox]_svg]:stroke-2",
  "[&_blockquote]:border-border [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-ink-muted",
  "[&_code]:code-inline [&_pre]:code-block",
  "[&_table]:w-full [&_table]:border-separate [&_table]:border-spacing-0 [&_table]:overflow-hidden [&_table]:rounded-md [&_table]:inset-ring [&_table]:inset-ring-border",
  "[&_th]:h-8.5 [&_th]:border-border [&_th]:border-b [&_th]:bg-alpha-4 [&_th]:px-3 [&_th]:text-left [&_th]:font-medium [&_th]:text-ink-muted [&_th]:text-xs",
  "[&_td]:h-9 [&_td]:border-border-subtle [&_td]:border-b [&_td]:px-3 [&_td]:text-label [&_td]:leading-4.5",
  "[&_tr:last-child_td]:border-b-0",
].join(" ");

export function CanvasBody({ canvas }: { readonly canvas: CanvasDocument }) {
  const { members, now } = useChatDirectory();
  const fragment = useMemo(
    () => canvasFragment(canvas.html, canvas.title),
    [canvas.html, canvas.title]
  );
  return (
    <div className="flex w-170 max-w-full flex-col gap-5">
      <h1 className="font-bold text-ink text-jumbo tracking-heading">
        {canvas.title}
      </h1>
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
      <div
        className={PROSE}
        ref={(node) => {
          if (node === null) {
            return;
          }
          node.replaceChildren(fragment?.cloneNode(true) ?? "");
          highlightCodeIn(node);
        }}
      />
    </div>
  );
}
