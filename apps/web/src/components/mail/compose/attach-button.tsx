import { useRef } from "react";
import { ComposerPlusIcon } from "@/components/chat/composer/frame/composer-icons";
import { MailTool } from "@/components/mail/compose/mail-tool";

export function AttachButton({
  onFiles,
}: {
  readonly onFiles: (files: readonly File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <MailTool
        aria-label="Attach files"
        onClick={() => input.current?.click()}
      >
        <ComposerPlusIcon />
      </MailTool>
      <input
        className="hidden"
        multiple
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
        ref={input}
        tabIndex={-1}
        type="file"
      />
    </>
  );
}
