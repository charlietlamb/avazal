import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { SentFileChip } from "@/components/chat/files/sent-file-chip";

export function FileChips({ files }: { readonly files: readonly ChatFile[] }) {
  return files.length === 0 ? null : (
    <div className="mt-0.5 flex flex-wrap gap-1.5">
      {files.map((file) => (
        <SentFileChip file={file} key={file.id} />
      ))}
    </div>
  );
}
