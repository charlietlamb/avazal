import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { Box } from "@/chat/media/file-kinds";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";

export function VideoFrame({
  box,
  children,
  tone,
}: {
  readonly box: Box;
  readonly children: ReactNode;
  readonly tone: "video" | "failure";
}) {
  return (
    <div
      className={cn(
        MEDIA_FRAME,
        "mt-0.5 max-w-full rounded-md",
        tone === "video" ? "bg-black" : "bg-fill-card"
      )}
      data-video-frame=""
      style={{ width: box.width, aspectRatio: `${box.width} / ${box.height}` }}
    >
      {children}
    </div>
  );
}
