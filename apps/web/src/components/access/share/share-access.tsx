import { useState } from "react";
import type { ShareTarget } from "@/access/share-targets";
import { ShareAccessLine } from "@/components/access/share/share-access-line";
import { ShareDialog } from "@/components/access/share/share-dialog";

export function ShareAccess({
  initialOpen = false,
  target,
}: {
  readonly initialOpen?: boolean;
  readonly target: ShareTarget;
}) {
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      <ShareAccessLine
        onShare={() => setOpen(true)}
        shareRef={target.shareRef}
      />
      {open ? (
        <ShareDialog
          onClose={() => setOpen(false)}
          preview={target.preview}
          shareRef={target.shareRef}
        />
      ) : null}
    </>
  );
}
