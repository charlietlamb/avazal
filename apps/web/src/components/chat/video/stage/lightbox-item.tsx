import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { type CSSProperties, Suspense } from "react";
import { isVideoFile } from "@/chat/media/file-kinds";
import { FileImage } from "@/components/chat/surfaces/file-image";
import { stageFit } from "@/components/chat/video/stage/stage-fit";
import { StageVideo } from "@/components/chat/video/stage/stage-video";

/* The inline preview fills the stage in case the original isn't cached from the message yet. */
const previewBehind = (preview: string | null | undefined) =>
  typeof preview === "string"
    ? ({
        backgroundImage: `url("${preview}")`,
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        backgroundSize: "contain",
      } satisfies CSSProperties)
    : {};

export function LightboxItem({ file }: { readonly file: ChatFile }) {
  if (!isVideoFile(file)) {
    return (
      <div className="flex size-full items-center justify-center [container-type:size]">
        <div
          data-lightbox-media=""
          style={{ ...stageFit(file), ...previewBehind(file.preview) }}
        >
          <FileImage file={file} fit="contain" />
        </div>
      </div>
    );
  }
  return (
    <Suspense fallback={null}>
      <StageVideo autoPlay file={file} key={file.id} />
    </Suspense>
  );
}
