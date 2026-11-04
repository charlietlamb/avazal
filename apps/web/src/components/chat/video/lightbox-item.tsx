import type { ChatFile } from "@avazal/schema/chat-message";
import { Suspense } from "react";
import { isVideoFile } from "@/chat/file-kinds";
import { FileImage } from "@/components/chat/surfaces/file-image";
import { stageFit } from "@/components/chat/video/stage-fit";
import { StageVideo } from "@/components/chat/video/stage-video";

export function LightboxItem({ file }: { readonly file: ChatFile }) {
  if (!isVideoFile(file)) {
    return (
      <div className="flex size-full items-center justify-center [container-type:size]">
        <div data-lightbox-media="" style={stageFit(file)}>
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
