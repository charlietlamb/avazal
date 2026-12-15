import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { type CSSProperties, Suspense } from "react";
import { inlineImageVariant, isVideoFile } from "@/chat/media/file-kinds";
import { FileImage, useFileHref } from "@/components/chat/surfaces/file-image";
import { MediaStage } from "@/components/chat/video/stage/media-stage";
import { stageFit } from "@/components/chat/video/stage/stage-fit";
import { StageVideo } from "@/components/chat/video/stage/stage-video";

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
      <MediaStage>
        <div
          data-lightbox-media=""
          style={{ ...stageFit(file), ...shownBehind([inline, file.preview]) }}
        >
          <FileImage file={file} fit="contain" />
        </div>
      </MediaStage>
    );
  }
  return (
    <Suspense fallback={null}>
      <StageVideo autoPlay file={file} key={file.id} />
    </Suspense>
  );
}
