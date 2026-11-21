import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { notifyError } from "@avazal/ui/lib/notifications/notify";
import { ImageIcon } from "@phosphor-icons/react";
import { useRef } from "react";
import { PHOTO_ACCEPT } from "@/components/chat/profile/photo/decode-photo";
import {
  removeNewTabBackground,
  uploadNewTabBackground,
} from "@/components/new-tab/background/new-tab-background";

const PROBLEM = "new-tab-background";

const upload = (file: File) =>
  uploadNewTabBackground(file).then((problem) => {
    if (problem !== null) {
      notifyError({ id: PROBLEM, title: problem });
    }
  });

export function NewTabBackgroundMenu({
  hasImage,
}: {
  readonly hasImage: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        accept={PHOTO_ACCEPT}
        aria-label="Upload background"
        className="sr-only"
        onChange={(event) => {
          const picked = event.target.files?.[0];
          event.target.value = "";
          if (picked) {
            upload(picked);
          }
        }}
        ref={input}
        type="file"
      />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          data-design="new-tab-background"
          render={
            <IconButton
              aria-label="New tab background"
              className="bg-panel/60 backdrop-blur-sm hover:bg-panel data-popup-open:bg-panel"
              look="header"
            />
          }
        >
          <ImageIcon weight="bold" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => input.current?.click()}>
            {hasImage ? "Change background…" : "Upload background…"}
          </DropdownMenuItem>
          {hasImage ? (
            <DropdownMenuItem onClick={() => removeNewTabBackground()}>
              Remove background
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
