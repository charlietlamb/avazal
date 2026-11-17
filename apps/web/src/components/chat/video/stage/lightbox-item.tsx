import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { type CSSProperties, Suspense } from "react";
import { inlineImageVariant, isVideoFile } from "@/chat/media/file-kinds";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";
import { stageFit } from "@/components/chat/video/stage/stage-fit";
import { StageVideo } from "@/components/chat/video/stage/stage-video";

/* The message's image is already cached, so it fills the stage while the original loads; the inline preview sits under it in case it isn't. */
const shownBehind = (layers: readonly (string | null | undefined)[]) => {
  const urls = layers.filter((layer) => typeof layer === "string");
  return urls.length === 0
    ? {}
    : ({
        backgroundImage: urls.map((url) => `url("${url}")`).join(", "),
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        backgroundSize: "contain",
      } satisfies CSSProperties);
};

export function LightboxItem({ file }: { readonly file: ChatFile }) {
  const inline = useFileHref()(file, inlineImageVariant(file));
  if (!isVideoFile(file)) {
    return (
      <div className="flex size-full items-center justify-center [container-type:size]">
        <div
          data-lightbox-media=""
          style={{ ...stageFit(file), ...shownBehind([inline, file.preview]) }}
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
