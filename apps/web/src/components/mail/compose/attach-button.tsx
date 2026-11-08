import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { PaperclipIcon } from "@phosphor-icons/react";
import { useRef } from "react";

export function AttachButton({
  onFiles,
}: {
  readonly onFiles: (files: readonly File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <IconButton
        aria-label="Attach files"
        look="mail-quiet"
        onClick={() => input.current?.click()}
      >
        <PaperclipIcon />
      </IconButton>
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
