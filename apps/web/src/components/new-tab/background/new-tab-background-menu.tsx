import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { showFailureToast } from "@avazal/ui/components/toast/show-failure-toast";
import { ImageIcon } from "@phosphor-icons/react";
import { type RefObject, useRef } from "react";
import {
  BACKGROUND_ACCEPT,
  removeNewTabBackground,
  uploadNewTabBackground,
} from "@/components/new-tab/background/new-tab-background";

const PROBLEM = "new-tab-background";

const upload = (file: File) =>
  uploadNewTabBackground(file).then((problem) => {
    if (problem !== null) {
      showFailureToast({ id: PROBLEM, title: problem });
    }
  });

export function NewTabBackgroundMenu({
  hasImage,
  returnFocus,
}: {
  readonly hasImage: boolean;
  readonly returnFocus: RefObject<HTMLInputElement | null>;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        accept={BACKGROUND_ACCEPT}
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
        <DropdownMenuContent
          align="end"
          className="w-48"
          finalFocus={returnFocus}
        >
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
