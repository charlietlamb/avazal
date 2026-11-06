import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { AudioAttachment } from "@/components/chat/audio/audio-attachment";

export function AudioFiles({
  files,
  message,
}: {
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage | null;
}) {
  return files.length === 0 ? null : (
    <div className="mt-1 flex flex-col gap-1.5" data-audio-files="">
      {files.map((file) => (
        <AudioAttachment file={file} key={file.id} message={message} />
      ))}
    </div>
  );
}
