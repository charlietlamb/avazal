import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { SentFileChip } from "@/components/chat/files/sent-file-chip";

export function SnippetFallback({ file }: { readonly file: ChatFile }) {
  return (
    <div className="flex flex-col gap-1.5">
      <SentFileChip file={file} />
      <p className="text-ink-subtle text-xs">
        Preview unavailable, the file still downloads.
      </p>
    </div>
  );
}
