import {
  MEDIA_CHROME,
  MEDIA_SHOWN,
} from "@avazal/ui/lib/media/video-player-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export function VideoPlayerBar({ children }: { readonly children: ReactNode }) {
  return (
    <div
      className={cn(
        "absolute inset-x-0 bottom-0 bg-linear-to-t from-media-scrim to-transparent px-2 pt-6 pb-1.5",
        MEDIA_CHROME,
        MEDIA_SHOWN,
        "focus-within:opacity-100"
      )}
      data-video-bar=""
    >
      {children}
    </div>
  );
}
