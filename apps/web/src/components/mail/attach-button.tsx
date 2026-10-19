import { Button } from "@avazal/ui/components/button";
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
      <Button
        aria-label="Attach files"
        onClick={() => input.current?.click()}
        size="mail-icon"
        variant="quiet"
      >
        <PaperclipIcon />
      </Button>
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
