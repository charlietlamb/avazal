import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { AudioAttachment } from "@/components/chat/audio/audio-attachment";

export function AudioFiles({ files }: { readonly files: readonly ChatFile[] }) {
  return files.length === 0 ? null : (
    <div className="mt-0.5 flex flex-col gap-1.5" data-audio-files="">
      {files.map((file) => (
        <AudioAttachment file={file} key={file.id} />
      ))}
    </div>
  );
}
