import type { ChatFile } from "@avazal/schema/chat-message";
import { Suspense } from "react";
import { isVideoFile } from "@/chat/file-kinds";
import { FileImage } from "@/components/chat/surfaces/file-image";
import { StageVideo } from "@/components/chat/video/stage-video";

export function LightboxItem({ file }: { readonly file: ChatFile }) {
  if (!isVideoFile(file)) {
    return (
      <div className="flex size-full items-center justify-center">
        <FileImage
          className="max-h-full max-w-full"
          file={file}
          fit="contain"
          variant="full"
        />
      </div>
    );
  }
  return (
    <Suspense fallback={null}>
      <StageVideo autoPlay file={file} key={file.id} />
    </Suspense>
  );
}
