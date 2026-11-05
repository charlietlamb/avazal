import type { ChatFile } from "@avazal/schema/chat-message";
import { type CSSProperties, Suspense } from "react";
import { isVideoFile } from "@/chat/file-kinds";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";
import { stageFit } from "@/components/chat/video/stage-fit";
import { StageVideo } from "@/components/chat/video/stage-video";

/* The thumbnail is already cached from the message, so it fills the stage while the original loads. */
const thumbBehind = (thumb: string | null): CSSProperties =>
  thumb === null
    ? {}
    : {
        backgroundImage: `url("${thumb}")`,
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        backgroundSize: "contain",
      };

export function LightboxItem({ file }: { readonly file: ChatFile }) {
  const thumb = useFileHref()(file, "thumb");
  if (!isVideoFile(file)) {
    return (
      <div className="flex size-full items-center justify-center [container-type:size]">
        <div
          data-lightbox-media=""
          style={{ ...stageFit(file), ...thumbBehind(thumb) }}
        >
          <FileImage file={file} fit="contain" variant="full" />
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
