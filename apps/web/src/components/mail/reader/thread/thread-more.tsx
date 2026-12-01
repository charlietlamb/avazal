import type { ThreadRow } from "@avazal/schema/mail/ai";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useState } from "react";
import { threadTarget } from "@/access/share-targets";
import { ShareDialog } from "@/components/access/share/share-dialog";
import { DotsIcon } from "@/components/chat/chat-icons";
import { READER_BAR_BUTTON } from "@/components/mail/reader/reader-bar-button";
import { useRunCommand } from "@/mail/commands/use-run-command";
import { gmailSearchUrl } from "@/mail/threads/thread-error";

export function ThreadMore({
  account,
  thread,
}: {
  readonly account: string | null;
  readonly thread: ThreadRow;
}) {
  const run = useRunCommand();
  const [sharing, setSharing] = useState(false);
  const share = threadTarget(thread);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <IconButton aria-label="More" className={READER_BAR_BUTTON}>
              <DotsIcon />
            </IconButton>
          }
        />
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => run("thread.unread")}>
            Mark unread
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() =>
              window.open(
                gmailSearchUrl(account, thread.subject),
                "_blank",
                "noopener"
              )
            }
          >
            Open in Gmail
          </DropdownMenuItem>
          {share === null ? null : (
            <DropdownMenuItem onClick={() => setSharing(true)}>
              Share access…
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {sharing && share !== null ? (
        <ShareDialog
          onClose={() => setSharing(false)}
          preview={share.preview}
          shareRef={share.shareRef}
        />
      ) : null}
    </>
  );
}
