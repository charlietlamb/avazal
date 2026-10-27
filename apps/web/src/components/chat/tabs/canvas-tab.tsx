import type { Conversation } from "@avazal/schema/chat";
import { ExternalId } from "@avazal/schema/chat-ids";
import type { CanvasDocument } from "@avazal/schema/chat-surfaces";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { canvasFragment } from "@/chat/canvas-html";
import { memberName } from "@/chat/chat-directory";
import { agoLabel } from "@/chat/chat-time";
import { rejectionReason } from "@/chat/surface-errors";
import { useSurfacesBackend } from "@/chat/surfaces-backend";
import { canvasQuery } from "@/chat/surfaces-queries";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ProviderLinkOut } from "@/components/chat/surfaces/provider-link";
import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";
import { SurfaceLinkOut } from "@/components/chat/surfaces/surface-link-out";
import { SurfaceState } from "@/components/chat/surfaces/surface-state";
import { ReadOnlyNotice } from "@/components/chat/tabs/read-only-notice";

const PROSE = [
  "flex flex-col gap-3.5 text-ink-body text-sm leading-5.5",
  "[&_a]:text-brand-text [&_a]:underline [&_a]:underline-offset-2",
  "[&_h1]:pt-2 [&_h1]:font-semibold [&_h1]:text-ink [&_h1]:text-xl",
  "[&_h2]:pt-2 [&_h2]:font-semibold [&_h2]:text-base [&_h2]:text-ink [&_h2+*]:-mt-1.5",
  "[&_h3]:pt-1 [&_h3]:font-semibold [&_h3]:text-ink [&_h3]:text-label",
  "[&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:pl-5",
  "[&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-1.5 [&_ol]:pl-5",
  "[&_li[data-check]]:-ml-5 [&_li[data-check]]:flex [&_li[data-check]]:list-none [&_li[data-check]]:items-center [&_li[data-check]]:gap-2.5",
  "[&_li[data-check=done]]:text-ink-faint [&_li[data-check=done]]:line-through",
  "[&_[data-checkbox]]:flex [&_[data-checkbox]]:size-3.5 [&_[data-checkbox]]:shrink-0 [&_[data-checkbox]]:items-center [&_[data-checkbox]]:justify-center [&_[data-checkbox]]:rounded-tile [&_[data-checkbox]]:inset-ring [&_[data-checkbox]]:inset-ring-edge",
  "[&_li[data-check=done]_[data-checkbox]]:bg-ink [&_li[data-check=done]_[data-checkbox]]:inset-ring-0",
  "[&_[data-checkbox]_svg]:size-2.5 [&_[data-checkbox]_svg]:fill-none [&_[data-checkbox]_svg]:stroke-panel [&_[data-checkbox]_svg]:stroke-2",
  "[&_blockquote]:border-border [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-ink-muted",
  "[&_code]:rounded-tile [&_code]:bg-chip [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs",
  "[&_pre]:rounded-control [&_pre]:bg-raised [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs",
  "[&_table]:w-full [&_table]:border-separate [&_table]:border-spacing-0 [&_table]:overflow-hidden [&_table]:rounded-md [&_table]:inset-ring [&_table]:inset-ring-border",
  "[&_th]:h-8.5 [&_th]:border-border [&_th]:border-b [&_th]:bg-alpha-4 [&_th]:px-3 [&_th]:text-left [&_th]:font-medium [&_th]:text-ink-muted [&_th]:text-xs",
  "[&_td]:h-9 [&_td]:border-border-subtle [&_td]:border-b [&_td]:px-3 [&_td]:text-label [&_td]:leading-4.5",
  "[&_tr:last-child_td]:border-b-0",
].join(" ");

const PLACEHOLDER: CanvasDocument = {
  fileId: ExternalId.make("placeholder"),
  title: "Placeholder canvas title",
  html: "<p>A placeholder paragraph about as long as the first paragraph of a canvas usually is, wrapping onto a second line.</p><h2>Placeholder heading</h2><p>Another placeholder line.</p>",
  editedBy: null,
  editedAt: null,
  link: null,
};

function CanvasBody({ canvas }: { readonly canvas: CanvasDocument }) {
  const { members, now } = useChatDirectory();
  const meta = [
    "Canvas",
    canvas.editedBy === null ? null : memberName(members, canvas.editedBy),
    canvas.editedAt === null
      ? null
      : `edited ${agoLabel(canvas.editedAt, now)}`,
    "read-only",
  ]
    .filter(Boolean)
    .join(" · ");
  const fragment = useMemo(
    () => canvasFragment(canvas.html, canvas.title),
    [canvas.html, canvas.title]
  );
  return (
    <div className="flex w-180 max-w-full flex-col gap-3.5">
      <div className="flex h-6.5 items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-ink-faint text-xs">{meta}</p>
        <ProviderLinkOut link={canvas.link} />
      </div>
      <h1 className="pt-1.5 font-semibold text-2xl text-ink tracking-heading">
        {canvas.title}
      </h1>
      <div
        className={PROSE}
        ref={(node) => {
          node?.replaceChildren(fragment?.cloneNode(true) ?? "");
        }}
      />
    </div>
  );
}

export function CanvasTab({
  conversation,
  fileId,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
}) {
  const backend = useSurfacesBackend();
  const { capabilities, workspaceId } = useChatDirectory();
  const enabled = capabilities?.canvases === true;
  const canvas = useQuery({
    ...canvasQuery(backend, workspaceId, conversation.id, fileId),
    enabled,
  });
  if (!enabled || (canvas.isError && canvas.data === undefined)) {
    return (
      <SurfaceState
        action={<SurfaceLinkOut to={conversation.id} />}
        description={
          rejectionReason(canvas.error) ??
          "This canvas can't be read from Avazal yet."
        }
        icon={<FileOutlineIcon />}
        title="Canvases aren't available here"
      />
    );
  }
  return (
    <>
      <ReadOnlyNotice noun="Canvases" to={conversation.id} />
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 pt-7 pb-12 [scrollbar-gutter:stable]">
        <SkeletonScope loading={canvas.data === undefined}>
          <CanvasBody canvas={canvas.data ?? PLACEHOLDER} />
        </SkeletonScope>
      </div>
    </>
  );
}
