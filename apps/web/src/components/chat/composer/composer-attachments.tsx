import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerFile } from "@/components/chat/composer/composer-file";

export function ComposerAttachments() {
  const { state } = useComposer();
  if (state.attachments.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-1.5 px-2 pb-1">
      {state.attachments.map((attachment) => (
        <ComposerFile attachment={attachment} key={attachment.id} />
      ))}
    </div>
  );
}
