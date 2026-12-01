import { sharedImagePath } from "@avazal/schema/api/viewables";
import type { ShareToken } from "@avazal/schema/refs/viewable-share";
import { canvasImageFileId } from "@avazal/slack/canvas/canvas-images";
import { useCallback } from "react";
import { CanvasProse } from "@/components/chat/tabs/canvas/canvas-prose";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";
import { DocumentByline } from "@/viewables/shared/document-byline";

export function SharedCanvas({
  author,
  html,
  title,
  token,
  updatedAt,
}: {
  readonly author: string | null;
  readonly html: string;
  readonly title: string;
  readonly token: ShareToken;
  readonly updatedAt: Date | null;
}) {
  const imageSource = useCallback(
    (src: string) => {
      const fileId = canvasImageFileId(src);
      return fileId === undefined
        ? null
        : sharedImagePath(token, fileId, "full");
    },
    [token]
  );
  return (
    <div className="flex flex-col items-center px-5 pt-12 pb-10 sm:px-6">
      <div className="flex w-170 max-w-full flex-col gap-5">
        <div className="flex flex-col gap-3">
          <CanvasTitle>{title}</CanvasTitle>
          <DocumentByline author={author} updatedAt={updatedAt} />
        </div>
        <CanvasProse html={html} imageSource={imageSource} title={title} />
      </div>
    </div>
  );
}
