import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { fileKindOf } from "@/components/chat/file-kind";
import { fileExtension } from "@/mail/compose-attachments";

export function FileKindIcon({
  className,
  file,
}: {
  readonly className?: string;
  readonly file: ChatFile;
}) {
  const { icon: Glyph, tone } = fileKindOf(
    fileExtension(file.name) || (file.fileType ?? "")
  );
  return (
    <Glyph aria-hidden="true" className={cn("shrink-0", tone, className)} />
  );
}
